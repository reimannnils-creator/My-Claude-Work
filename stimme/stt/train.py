"""Training des Conformer-CTC (STT) nach ARCHITEKTUR.md §7.

  python -m stimme.stt.train --config configs/stt_main.json --run NAME --threads 2 --max-hours 6 [--resume]

* Zeitbasierter LR-Plan: Fortschritt = verbrauchte Trainingszeit / ``--max-hours`` (über Resume kumuliert);
  Warmup + Cosine. AdamW, Grad-Clipping, Gradient-Accumulation, EMA (Eval/Export nutzen EMA).
* Atomare Checkpoints (``ckpt_last.pt`` alle ``ckpt_every_min``, ``ckpt_best.pt`` bei bestem Dev-CER),
  SIGTERM/SIGINT-sicher, Logging ~30 s + ``metrics.jsonl``.
* ``ckpt_*.pt`` enthalten unter ``state_dict`` die EMA-Gewichte (direkt per ``load_inference`` ladbar);
  Roh-Gewichte, Optimizer und Datenposition liegen unter ``train`` (nur ``ckpt_last.pt``).
* Overrides: ``--set optim.lr=0.001 --set model.d_model=192`` (Punktnotation).
"""
from __future__ import annotations

import os

# Vor dem Import von torch (libgomp liest die Variable beim Laden): wartende OpenMP-Threads schlafen statt zu
# spinnen. Bei überbuchten Kernen (andere Jobs) bricht der Durchsatz mit Spin-Wait um das 4-5-Fache ein.
os.environ.setdefault("OMP_WAIT_POLICY", "PASSIVE")

import argparse
import copy
import dataclasses
import json
import math
import signal
import sys
import time
from pathlib import Path

import numpy as np
import torch

from stimme.config import REPO, RUNS, STT, STT_DATA
from stimme.stt.augment import AugmentConfig
from stimme.stt.data import (STTCorpus, TrainLoader, dev_subset, eval_batches, load_feat_meta, load_tokenizer,
                             tokenizer_vocab_size)
from stimme.stt.eval import evaluate
from stimme.stt.model import DEFAULT_MODEL_CFG, build_model, count_params, ctc_loss_sum

DEFAULTS: dict = {
    "model": {},
    "data": {
        "dir": None, "bpe": "bpe_512.json", "max_frames": 24000, "min_utt_frames": 100,
        "max_utt_frames": 2000, "sort_jitter": 0.1, "pad_to": 8, "prefetch": 4, "limit_utts": 0, "max_utts": 0,
    },
    "augment": {"freq_masks": 2, "freq_width": 10, "time_masks": 2, "time_width": 40, "time_max_frac": 0.15,
                "tempo_prob": 0.0, "tempo_range": [0.9, 1.1], "strength_start": 0.3, "ramp": 0.3},
    "optim": {"lr": 2e-3, "weight_decay": 0.01, "betas": [0.9, 0.98], "eps": 1e-8, "warmup_frac": 0.03,
              "final_lr_frac": 0.02, "grad_clip": 5.0, "accum": 1, "ema_decay": 0.999, "inter_weight": 0.3,
              "inter_start_frac": 0.0},
    "train": {"seed": 1, "log_every_s": 30, "ckpt_every_min": 10, "eval_every_min": 10, "eval_first_min": 4,
              "eval_utts": 200, "eval_max_frames": 40000, "bf16": True, "compile": False, "ckpt_every_steps": 0,
              "eval_every_steps": 0, "schedule_steps": 0, "clock": "wall"},
}


def deep_update(base: dict, upd: dict) -> dict:
    for k, v in upd.items():
        if isinstance(v, dict) and isinstance(base.get(k), dict):
            deep_update(base[k], v)
        else:
            base[k] = v
    return base


def apply_overrides(cfg: dict, sets: list[str]) -> dict:
    for s in sets or []:
        key, _, val = s.partition("=")
        try:
            v = json.loads(val)
        except json.JSONDecodeError:
            v = val
        d = cfg
        parts = key.split(".")
        for p in parts[:-1]:
            d = d.setdefault(p, {})
        d[parts[-1]] = v
    return cfg


def load_config(path, sets=None) -> dict:
    cfg = copy.deepcopy(DEFAULTS)
    if path:
        deep_update(cfg, json.loads(Path(path).read_text()))
    return apply_overrides(cfg, sets or [])


def lr_at(progress: float, o: dict) -> float:
    wu = o["warmup_frac"]
    if progress < wu:
        return o["lr"] * max(progress / wu, 0.02)
    t = min(1.0, (progress - wu) / max(1e-9, 1.0 - wu))
    f = o["final_lr_frac"]
    return o["lr"] * (f + (1.0 - f) * 0.5 * (1.0 + math.cos(math.pi * t)))


def atomic_save(obj, path: Path) -> None:
    tmp = Path(str(path) + ".tmp")
    torch.save(obj, tmp)
    os.replace(tmp, path)


class Stop:
    flag = False

    @classmethod
    def handler(cls, signum, frame):  # noqa: ARG003
        cls.flag = True


def train(cfg: dict, run: str, threads: int, max_hours: float, resume: bool = False, data_dir: str | None = None,
          max_steps: int = 0, run_dir: Path | None = None, quiet: bool = False) -> dict:
    t_cfg, o, d, a = cfg["train"], cfg["optim"], cfg["data"], cfg["augment"]
    run_dir = Path(run_dir) if run_dir else RUNS / run
    run_dir.mkdir(parents=True, exist_ok=True)
    log_f = open(run_dir / "log.txt", "a", encoding="utf-8")
    metrics_f = open(run_dir / "metrics.jsonl", "a", encoding="utf-8")

    def log(msg: str):
        line = f"{time.strftime('%H:%M:%S')} {msg}"
        if not quiet:
            print(line, flush=True)
        log_f.write(line + "\n")
        log_f.flush()

    def metric(rec: dict):
        metrics_f.write(json.dumps(rec) + "\n")
        metrics_f.flush()

    torch.set_num_threads(threads)
    try:
        torch.set_num_interop_threads(1)
    except RuntimeError:
        pass
    seed = int(t_cfg["seed"])
    torch.manual_seed(seed)
    np.random.seed(seed)

    # ---- Daten -------------------------------------------------------------------------------
    ddir = Path(data_dir or d.get("dir") or STT_DATA)
    bpe_path = ddir / d["bpe"] if not Path(d["bpe"]).is_absolute() else Path(d["bpe"])
    tok = load_tokenizer(bpe_path)
    vocab = tokenizer_vocab_size(tok)
    mcfg = {**DEFAULT_MODEL_CFG, **cfg["model"], "vocab_size": vocab}
    strides = mcfg["strides"]
    fmeta = load_feat_meta(ddir)
    t0 = time.time()
    train_c = STTCorpus(ddir, "train", tok, strides, d["min_utt_frames"], d["max_utt_frames"], d["limit_utts"], fmeta)
    dev_c = STTCorpus(ddir, "dev", tok, strides, d["min_utt_frames"], 4000, 0, fmeta)
    dev_idx = dev_subset(dev_c, t_cfg["eval_utts"])
    dev_batches = eval_batches(dev_c, dev_idx, t_cfg["eval_max_frames"], d["pad_to"])
    log(f"Daten: train {train_c.n} Äußerungen / {train_c.hours:.1f} h (verworfen {train_c.drop}), dev {dev_c.n}, "
        f"Eval-Teilmenge {len(dev_idx)}; Vokabular {vocab}; Aufbereitung {time.time()-t0:.1f}s")

    # ---- Modell / Optimizer ------------------------------------------------------------------
    model = build_model(mcfg)
    model.train()
    ema_model = copy.deepcopy(model)
    ema_model.eval()
    for p in ema_model.parameters():
        p.requires_grad_(False)
    params = [p for p in model.parameters() if p.requires_grad]
    decay = [p for p in params if p.ndim >= 2]
    no_decay = [p for p in params if p.ndim < 2]
    try:
        opt = torch.optim.AdamW([{"params": decay, "weight_decay": o["weight_decay"]}, {"params": no_decay, "weight_decay": 0.0}],
                                lr=o["lr"], betas=tuple(o["betas"]), eps=o["eps"], fused=True)
    except Exception:  # noqa: BLE001
        opt = torch.optim.AdamW([{"params": decay, "weight_decay": o["weight_decay"]}, {"params": no_decay, "weight_decay": 0.0}],
                                lr=o["lr"], betas=tuple(o["betas"]), eps=o["eps"])
    fwd = torch.compile(model) if t_cfg["compile"] else model
    ema_p = list(ema_model.parameters())
    n_params = count_params(model)

    full_cfg = {"model": mcfg, "features": dataclasses.asdict(STT), "train": cfg}
    meta_base = {
        "feat_mean": fmeta.mean.tolist(), "feat_std": fmeta.std.tolist(), "q_min": fmeta.q_min, "q_step": fmeta.q_step,
        "vocab_size": vocab, "subsampling": model.subsampling, "bpe_file": "bpe.json", "bpe_src": str(bpe_path),
        "n_params": n_params, "arch": "conformer-ctc",
    }

    state = {"step": 0, "epoch": 0, "batch_idx": 0, "train_seconds": 0.0, "best_cer": float("inf"), "audio_seconds": 0.0,
             "skipped": 0}
    last_path, best_path = run_dir / "ckpt_last.pt", run_dir / "ckpt_best.pt"
    last_dev: dict = {}
    if resume and last_path.exists():
        ck = torch.load(last_path, map_location="cpu", weights_only=False)
        model.load_state_dict(ck["train"]["model"])
        ema_model.load_state_dict(ck["state_dict"])
        opt.load_state_dict(ck["train"]["optimizer"])
        state.update(ck["train"]["state"])
        last_dev = ck["meta"].get("dev", {})
        torch.set_rng_state(ck["train"]["torch_rng"])
        log(f"RESUME: Schritt {state['step']}, Epoche {state['epoch']}.{state['batch_idx']}, "
            f"{state['train_seconds']/3600:.3f} h verbraucht")
        del ck
    else:
        ema_model.load_state_dict(model.state_dict())
        (run_dir / "config.json").write_text(json.dumps(full_cfg, indent=1))
    log(f"Modell: {n_params/1e6:.2f} M Parameter, Subsampling {model.subsampling}x, d={mcfg['d_model']}, "
        f"L={mcfg['n_layers']}, InterCTC@{mcfg['inter_ctc_layer']}; Threads {threads}; bf16 {t_cfg['bf16']}")

    aug = AugmentConfig.from_dict(a)
    loader = TrainLoader(train_c, d["max_frames"], seed, state["epoch"], state["batch_idx"], aug, d["sort_jitter"],
                         d["pad_to"], d["prefetch"], d["max_utts"])
    log(f"Batches/Epoche: {loader.batches_per_epoch(state['epoch'])} (max_frames {d['max_frames']}, accum {o['accum']})")
    it = iter(loader)

    total_s = max_hours * 3600.0
    sched_steps = int(t_cfg["schedule_steps"])  # >0: schrittbasierter Plan (Tests/deterministische Experimente)
    Stop.flag = False
    try:
        signal.signal(signal.SIGTERM, Stop.handler)
        signal.signal(signal.SIGINT, Stop.handler)
    except ValueError:  # nicht im Hauptthread (z. B. Tests)
        pass

    def sync_buffers():
        for (_, be), (_, bm) in zip(ema_model.named_buffers(), model.named_buffers()):
            be.copy_(bm)

    def save_ckpt(path: Path, full: bool):
        sync_buffers()
        meta = {**meta_base, "dev": last_dev, "step": state["step"], "train_hours": state["train_seconds"] / 3600}
        ck = {"config": full_cfg, "state_dict": ema_model.state_dict(), "meta": meta}
        if full:
            ck["train"] = {"model": model.state_dict(), "optimizer": opt.state_dict(), "state": dict(state),
                           "torch_rng": torch.get_rng_state()}
        atomic_save(ck, path)

    def do_eval() -> dict:
        nonlocal last_dev
        sync_buffers()
        t = time.time()
        res = evaluate(ema_model, dev_c, dev_batches, tok, bf16=t_cfg["bf16"])
        dt = time.time() - t
        last_dev = {"cer": res["cer"], "wer": res["wer"], "ctc": res["ctc"], "n": res["n"], "step": state["step"]}
        metric({"type": "eval", "step": state["step"], "train_h": state["train_seconds"] / 3600, "cer": res["cer"],
                "wer": res["wer"], "ctc": res["ctc"], "eval_s": dt, "t": time.time()})
        ex = " | ".join(f"'{h[:60]}'" for h in res["hyps"][:2])
        log(f"EVAL (EMA) Schritt {state['step']}: CER {res['cer']*100:.2f}%  WER {res['wer']*100:.2f}%  CTC/Tok {res['ctc']:.3f}  ({dt:.1f}s)  {ex}")
        if res["cer"] < state["best_cer"]:
            state["best_cer"] = res["cer"]
            save_ckpt(best_path, full=False)
        return res

    # ---- Trainingsschleife ---------------------------------------------------------------------
    # clock="cpu": Fortschritt = Prozess-CPU-Zeit/Threads (fair vergleichbar, auch wenn andere Jobs die Kerne belasten)
    use_cpu_clock = t_cfg["clock"] == "cpu"

    def clock() -> float:
        return time.process_time() / threads if use_cpu_clock else time.monotonic()

    t_start = clock()
    base_s = state["train_seconds"]
    last_log = last_ckpt = last_eval = time.monotonic()
    first_eval_done = state["step"] > 0
    win = {"loss": 0.0, "ctc": 0.0, "inter": 0.0, "audio": 0.0, "n": 0, "wait": 0.0, "t": time.monotonic(), "gn": 0.0,
           "tok": 0}
    stop_reason = "zeit"
    inter_w = o["inter_weight"]
    accum = int(o["accum"])
    while True:
        elapsed = base_s + (clock() - t_start)
        state["train_seconds"] = elapsed
        progress = state["step"] / sched_steps if sched_steps else elapsed / total_s
        if Stop.flag:
            stop_reason = "signal"
            break
        if progress >= 1.0:
            break
        if max_steps and state["step"] >= max_steps:
            stop_reason = "max_steps"
            break
        lr = lr_at(progress, o)
        for g in opt.param_groups:
            g["lr"] = lr
        inter_w = o["inter_weight"] if progress >= o["inter_start_frac"] else 0.0  # InterCTC erst nach dem Anlauf
        aug.strength = a["strength_start"] + (1.0 - a["strength_start"]) * min(1.0, progress / max(1e-9, a["ramp"]))

        tw = time.monotonic()
        micro = [next(it) for _ in range(accum)]
        win["wait"] += time.monotonic() - tw
        n_tok = sum(int(m[2]["y_len"].sum()) for m in micro)
        opt.zero_grad(set_to_none=True)
        l_ctc = l_int = 0.0
        for _, _, b, _ in micro:
            with torch.autocast("cpu", dtype=torch.bfloat16, enabled=t_cfg["bf16"]):
                out = fwd(b["x"], b["x_len"], return_aux=inter_w > 0)
            logits, ol = out[0], out[1]
            aux = out[2] if len(out) > 2 else {}
            loss_c = ctc_loss_sum(logits, ol, b["y"], b["y_len"]) / n_tok
            loss = loss_c
            l_ctc += float(loss_c.detach())
            if "inter_logits" in aux and inter_w > 0:
                loss_i = ctc_loss_sum(aux["inter_logits"], ol, b["y"], b["y_len"]) / n_tok
                loss = loss + inter_w * loss_i
                l_int += float(loss_i.detach())
            loss.backward()
            win["audio"] += float(b["x_len"].sum()) / 100.0
        gn = float(torch.nn.utils.clip_grad_norm_(params, o["grad_clip"], foreach=True))
        if math.isfinite(gn) and math.isfinite(l_ctc):
            opt.step()
            with torch.no_grad():
                dcy = min(o["ema_decay"], (1.0 + state["step"]) / (10.0 + state["step"]))
                torch._foreach_mul_(ema_p, dcy)
                torch._foreach_add_(ema_p, [p.detach() for p in model.parameters()], alpha=1.0 - dcy)
        else:
            state["skipped"] += 1
            log(f"WARNUNG: nicht-endlicher Verlust/Gradient (loss {l_ctc}, gn {gn}) -> Schritt übersprungen")
        state["step"] += 1
        state["epoch"], state["batch_idx"] = micro[-1][3]
        state["audio_seconds"] += sum(float(m[2]["x_len"].sum()) / 100.0 for m in micro)
        win["loss"] += l_ctc + inter_w * l_int
        win["ctc"] += l_ctc
        win["inter"] += l_int
        win["gn"] += gn if math.isfinite(gn) else 0.0
        win["tok"] += n_tok
        win["n"] += 1

        now = time.monotonic()
        if now - last_log >= t_cfg["log_every_s"]:
            dt = now - win["t"]
            n = max(1, win["n"])
            rem_h = max(0.0, total_s - elapsed) / 3600
            log(f"step {state['step']} ep {state['epoch']}:{state['batch_idx']}/{loader.batches_per_epoch(state['epoch'])} | loss {win['loss']/n:.3f} "
                f"(ctc {win['ctc']/n:.3f} inter {win['inter']/n:.3f}) | lr {lr:.2e} gn {win['gn']/n:.2f} | "
                f"{win['audio']/dt:.0f} aud-s/s | wait {100*win['wait']/dt:.0f}% | "
                f"{elapsed/3600:.2f}/{max_hours:.2f} h, Rest {rem_h:.2f} h | Dev-CER {last_dev.get('cer', float('nan'))*100:.1f}%")
            metric({"type": "train", "step": state["step"], "train_h": elapsed / 3600, "loss": win["loss"] / n,
                    "ctc": win["ctc"] / n, "inter": win["inter"] / n, "lr": lr, "gn": win["gn"] / n,
                    "aud_s_per_s": win["audio"] / dt, "wait_frac": win["wait"] / dt, "epoch": state["epoch"],
                    "t": time.time()})
            win.update({"loss": 0.0, "ctc": 0.0, "inter": 0.0, "audio": 0.0, "n": 0, "wait": 0.0, "t": now, "gn": 0.0, "tok": 0})
            last_log = now
        due_eval = (t_cfg["eval_every_steps"] and state["step"] % t_cfg["eval_every_steps"] == 0) or (
            not t_cfg["eval_every_steps"]
            and now - last_eval >= 60 * (t_cfg["eval_every_min"] if first_eval_done else t_cfg["eval_first_min"]))
        if due_eval:
            do_eval()
            first_eval_done = True
            last_eval = time.monotonic()
        due_ckpt = (t_cfg["ckpt_every_steps"] and state["step"] % t_cfg["ckpt_every_steps"] == 0) or (
            not t_cfg["ckpt_every_steps"] and time.monotonic() - last_ckpt >= 60 * t_cfg["ckpt_every_min"])
        if due_ckpt:
            state["train_seconds"] = base_s + (clock() - t_start)
            save_ckpt(last_path, full=True)
            last_ckpt = time.monotonic()

    # ---- Abschluss -----------------------------------------------------------------------------
    loader.close()
    state["train_seconds"] = base_s + (clock() - t_start)
    res = do_eval() if stop_reason != "signal" else None
    save_ckpt(last_path, full=True)
    summary = {"stop": stop_reason, "step": state["step"], "train_h": state["train_seconds"] / 3600,
               "dev": last_dev, "best_cer": state["best_cer"], "epochs": state["epoch"] + state["batch_idx"] / max(1, loader.batches_per_epoch(state["epoch"])),
               "audio_hours_seen": state["audio_seconds"] / 3600}
    (run_dir / "summary.json").write_text(json.dumps(summary, indent=1))
    log(f"ENDE ({stop_reason}): {json.dumps(summary)}")
    if stop_reason == "zeit":
        (run_dir / "DONE").write_text(json.dumps(summary))
    return summary


def main():
    p = argparse.ArgumentParser(description="STT-Training (Conformer-CTC)")
    p.add_argument("--config", default=str(REPO / "configs" / "stt_main.json"))
    p.add_argument("--run", required=True)
    p.add_argument("--threads", type=int, default=2)
    p.add_argument("--max-hours", type=float, default=6.0)
    p.add_argument("--resume", action="store_true")
    p.add_argument("--data-dir", default=None)
    p.add_argument("--max-steps", type=int, default=0)
    p.add_argument("--set", action="append", default=[], help="Override, z. B. optim.lr=0.001")
    a = p.parse_args()
    cfg = load_config(a.config, a.set)
    train(cfg, a.run, a.threads, a.max_hours, a.resume, a.data_dir, a.max_steps)


if __name__ == "__main__":
    main()
