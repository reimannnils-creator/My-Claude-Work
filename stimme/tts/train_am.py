"""Training des TTS-Akustikmodells (ARCHITEKTUR §7).

    python -m stimme.tts.train_am --config configs/tts_am_main.json --run am_main --threads 2 --max-hours 5 [--resume]
    python -m stimme.tts.train_am export --run am_main [--out models/tts/am.pt]        # fp16, inference-only
    python -m stimme.tts.train_am bench --config configs/tts_am_main.json --threads 1   # Schrittzeit-Benchmark (Zufallsdaten)

Läuft nach ``$STIMME_DATA/runs/<run>/``: ``log.txt``, ``metrics.jsonl``, ``ckpt_last.pt``, ``ckpt_best.pt`` (beide mit EMA-Gewichten in
``state_dict`` -> direkt per ``load_acoustic_model`` ladbar; Optimizer/Rohgewichte in ``train_state``). LR-Plan (Warmup + Cosine)
und Laufzeit folgen der **Wall-Clock** (``--max-hours``), nicht Epochen.
"""
from __future__ import annotations

import argparse
import copy
import json
import math
import os
import signal
import sys
import time
from pathlib import Path

import numpy as np
import torch

from stimme import config as C
from stimme.tts import data as D
from stimme.tts import model as M
from stimme.tts.aligner import set_language

DEFAULT_TRAIN = dict(
    max_frames=12000,  # Gesamtframes je Batch inkl. Padding
    max_utts=96,
    lr=1.0e-3,
    min_lr_ratio=0.02,
    warmup_steps=400,
    betas=[0.9, 0.98],
    weight_decay=0.01,
    grad_clip=1.0,
    ema_decay=0.999,
    seed=1,
    mel_weight_mode="raw",
    loss_weights=dict(mel=1.0, mel_post=1.0, dur=1.0, pitch=0.5, voiced=0.1, energy=0.5, gv=0.0),
    eval_every_min=8.0,
    ckpt_every_min=8.0,
    val_utts=60,
    log_every_s=30.0,
    max_hours=5.0,
)


def load_config(path: str | Path | None) -> dict:
    cfg = json.loads(Path(path).read_text()) if path else {}
    out = {"model": M.model_cfg(cfg.get("model", {})), "train": dict(DEFAULT_TRAIN), "data": dict(cfg.get("data", {}))}
    tr = cfg.get("train", {})
    lw = dict(DEFAULT_TRAIN["loss_weights"])
    lw.update(tr.get("loss_weights", {}))
    out["train"].update(tr)
    out["train"]["loss_weights"] = lw
    return out


class Logger:
    def __init__(self, run_dir: Path):
        self.log = open(run_dir / "log.txt", "a", buffering=1, encoding="utf-8")
        self.metrics = open(run_dir / "metrics.jsonl", "a", buffering=1, encoding="utf-8")

    def line(self, s: str) -> None:
        stamp = time.strftime("%H:%M:%S")
        print(f"{stamp} {s}", flush=True)
        self.log.write(f"{stamp} {s}\n")

    def metric(self, d: dict) -> None:
        self.metrics.write(json.dumps(d) + "\n")


def save_atomic(obj: dict, path: Path) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    torch.save(obj, tmp)
    os.replace(tmp, path)


class EMA:
    def __init__(self, model: torch.nn.Module, decay: float):
        self.model = copy.deepcopy(model).eval()
        for p in self.model.parameters():
            p.requires_grad_(False)
        self.decay = decay
        self.src = [p for p in model.parameters()]
        self.dst = [p for p in self.model.parameters()]

    @torch.no_grad()
    def update(self, step: int) -> None:
        d = min(self.decay, (1 + step) / (10 + step))
        torch._foreach_mul_(self.dst, d)
        torch._foreach_add_(self.dst, [p.detach() for p in self.src], alpha=1 - d)


# --------------------------------------------------------------------------------------------------
# Evaluation (Val)
# --------------------------------------------------------------------------------------------------
@torch.no_grad()
def evaluate(model: M.AcousticModel, batches: list[dict], norm: D.Norm) -> dict:
    """Val-Metriken mit GT-Dauern: Mel-L1 (roh, ln) teacher-forced und mit vorhergesagtem Pitch/Energie, Dauer-MAE, F0-Fehler."""
    model.eval()
    std = torch.as_tensor(norm.mel_std_np)
    l1_tf = l1_fr = 0.0
    n_el = 0
    dur_abs = dur_n = 0.0
    len_ratio = []
    f0_se = f0_n = 0.0
    f0_pred, f0_true = [], []
    v_acc = v_n = 0.0
    for b in batches:
        with torch.autocast("cpu", dtype=torch.bfloat16):
            o1 = model(b["ids"], b["dur"], b["f0"], b["voiced"], b["energy"], teacher_forcing=True)
            o2 = model(b["ids"], b["dur"], teacher_forcing=False)
        fv = o1["frame_valid"]
        t = fv.shape[1]
        tgt = b["mel"][:, :t]
        if tgt.shape[1] < t:
            tgt = torch.nn.functional.pad(tgt, (0, 0, 0, t - tgt.shape[1]))
        w = fv.unsqueeze(-1).float() * std
        l1_tf += float(((o1["mel"].float() - tgt).abs() * w).sum())
        l1_fr += float(((o2["mel"].float() - tgt).abs() * w).sum())
        n_el += int(fv.sum()) * tgt.shape[2]
        tv = o2["token_valid"]
        pd = torch.round(torch.expm1(o2["log_dur"].float())).clamp_min(0)
        dur_abs += float(((pd - b["dur"].float()).abs() * tv).sum())
        dur_n += float(tv.sum())
        len_ratio += (pd.mul(tv).sum(1) / b["dur"].float().sum(1)).tolist()
        r = model.r
        bsz = tgt.shape[0]
        gt_f0 = torch.nn.functional.pad(b["f0"], (0, t - b["f0"].shape[1])).reshape(bsz, t // r, r)
        gt_v = torch.nn.functional.pad(b["voiced"], (0, t - b["voiced"].shape[1])).reshape(bsz, t // r, r)
        fvs = fv.reshape(bsz, t // r, r).float()
        pv = (o2["voiced_logit"].float() > 0).float()
        v_acc += float(((pv == gt_v).float() * fvs).sum())
        v_n += float(fvs.sum())
        both = gt_v * pv * fvs
        err = (o2["pitch"].float() - gt_f0) * (12.0 / math.log(2.0)) * norm.f0_std  # Halbtöne
        f0_se += float((err ** 2 * both).sum())
        f0_n += float(both.sum())
        sel = both.bool()
        f0_pred.append(o2["pitch"].float()[sel])
        f0_true.append(gt_f0[sel])
    fp, ft = torch.cat(f0_pred), torch.cat(f0_true)
    corr = float(torch.corrcoef(torch.stack([fp, ft]))[0, 1]) if fp.numel() > 2 else float("nan")
    return dict(
        val_mel_l1_tf=l1_tf / max(n_el, 1),
        val_mel_l1=l1_fr / max(n_el, 1),  # GT-Dauern, vorhergesagter Pitch/Energie (= Synthese-Pfad)
        val_dur_mae_frames=dur_abs / max(dur_n, 1),
        val_len_ratio=float(np.mean(len_ratio)),
        val_f0_rmse_st=math.sqrt(f0_se / max(f0_n, 1)),
        val_f0_corr=corr,
        val_voiced_acc=v_acc / max(v_n, 1),
    )


# --------------------------------------------------------------------------------------------------
# Training
# --------------------------------------------------------------------------------------------------
def lr_at(progress: float, step: int, tr: dict) -> float:
    warm = min(1.0, (step + 1) / max(1, tr["warmup_steps"]))
    p = min(max(progress, 0.0), 1.0)
    cos = tr["min_lr_ratio"] + (1 - tr["min_lr_ratio"]) * 0.5 * (1 + math.cos(math.pi * p))
    return tr["lr"] * warm * cos


def make_optimizer(model: torch.nn.Module, tr: dict) -> torch.optim.Optimizer:
    decay, no_decay = [], []
    for n, p in model.named_parameters():
        (no_decay if p.dim() < 2 or n.endswith(".bias") else decay).append(p)
    return torch.optim.AdamW([{"params": decay, "weight_decay": tr["weight_decay"]}, {"params": no_decay, "weight_decay": 0.0}],
                             lr=tr["lr"], betas=tuple(tr["betas"]))


def build_meta(model: M.AcousticModel, norm: D.Norm, extra: dict) -> dict:
    meta = norm.to_meta()
    try:
        from stimme.text.frontend import get_frontend

        fe = get_frontend()
        meta.update(symbols_sha1=fe.symbols_sha1, n_symbols=fe.n_symbols, lang=fe.lang)
    except Exception:  # noqa: BLE001
        pass
    meta.update(n_params=M.count_parameters(model), reduction=model.r, pad_id=M.PAD, **extra)
    return meta


# Zeichen -> deutsches Phonemsymbol, dessen Einbettung die englische Buchstaben-Einbettung initialisiert (nur Startwert; ein
# Ausspracheregister gibt es dadurch nicht – das Modell lernt die Zuordnung Buchstabenfolge -> Klang selbst)
EN_LETTER_INIT = {"a": "a", "b": "b", "c": "k", "d": "d", "e": "ɛ", "f": "f", "g": "g", "h": "h", "i": "ɪ", "j": "dʒ", "k": "k",
                  "l": "l", "m": "m", "n": "n", "o": "ɔ", "p": "p", "q": "k", "r": "ʁ", "s": "s", "t": "t", "u": "ʊ", "v": "v",
                  "w": "v", "x": "k", "y": "j", "z": "z"}


def warm_start(model: M.AcousticModel, ckpt_path: str, lang: str, embed_init: str = "letters") -> str:
    """Übernimmt alle Gewichte außer der Symbol-Einbettung aus einem (deutschen) Akustikmodell-Checkpoint.

    ``embed_init``: ``letters`` = Zeichen/Pausen aus den Einbettungen ähnlicher deutscher Symbole (``EN_LETTER_INIT``),
    ``random`` = zufällig, nur Sonderzeichen (``<pad> <unk> <sp>`` und Interpunktion) werden kopiert."""
    ck = torch.load(ckpt_path, map_location="cpu", weights_only=False)
    src = {k: (v.float() if v.is_floating_point() else v) for k, v in ck["state_dict"].items()}
    own = model.state_dict()
    take = {k: v for k, v in src.items() if k in own and own[k].shape == v.shape and not k.startswith("embed.")
            and k not in ("mel_mean", "mel_std", "stats")}
    model.load_state_dict(take, strict=False)
    from stimme.text import phonemes as DE
    from stimme.text.frontend import get_frontend

    fe = get_frontend(lang)
    emb_src = src["embed.weight"]
    emb = model.embed.weight.data
    n_copied = 0
    for i, sym in enumerate(fe.symbols):
        if sym in DE.SYMBOL_TO_ID and (sym.startswith("<") or sym in DE.PUNCT):
            emb[i] = emb_src[DE.SYMBOL_TO_ID[sym]]
            n_copied += 1
        elif embed_init == "letters" and lang == "en" and sym in EN_LETTER_INIT:
            emb[i] = emb_src[DE.SYMBOL_TO_ID[EN_LETTER_INIT[sym]]]
            n_copied += 1
    emb[0].zero_()
    return (f"Warmstart aus {ckpt_path}: {len(take)}/{len(own)} Tensoren übernommen, Einbettung {n_copied}/{len(fe.symbols)} Zeilen "
            f"initialisiert ({embed_init}); neu/zufällig: {sorted(set(own) - set(take))}")


def train(args: argparse.Namespace) -> int:
    lang = getattr(args, "lang", "de")
    set_language(lang)
    init_ckpt, embed_init = getattr(args, "init", None), getattr(args, "embed_init", "letters")
    cfg = load_config(args.config)
    tr = cfg["train"]
    if args.max_hours is not None:
        tr["max_hours"] = args.max_hours
    if args.lr is not None:
        tr["lr"] = args.lr
    torch.set_num_threads(args.threads)
    try:
        torch.set_num_interop_threads(1)
    except RuntimeError:
        pass
    run_dir = C.RUNS / args.run
    run_dir.mkdir(parents=True, exist_ok=True)
    log = Logger(run_dir)
    torch.manual_seed(tr["seed"])
    np.random.seed(tr["seed"])

    ck_exists = (run_dir / "ckpt_last.pt").is_file()
    corpus = D.load_corpus(args.data or cfg["data"].get("dir"), min_frames=cfg["data"].get("min_frames", 24),
                           max_frames=cfg["data"].get("max_utt_frames", 1100))
    norm = corpus.norm
    train_idx = corpus.split("train")
    val_all = corpus.split("val")
    stride = max(1, len(val_all) // max(1, tr["val_utts"]))
    val_idx = val_all[::stride][: tr["val_utts"]]
    n_sym = corpus.n_symbols_hint()
    if "n_symbols" not in cfg["model"] or cfg["model"]["n_symbols"] < n_sym:
        cfg["model"]["n_symbols"] = max(cfg["model"]["n_symbols"], n_sym)
    try:
        from stimme.text.frontend import get_frontend

        cfg["model"]["n_symbols"] = get_frontend().n_symbols
    except Exception:  # noqa: BLE001
        pass
    model = M.build_acoustic_model(cfg)
    model.set_stats(norm.mel_mean, norm.mel_std, norm.f0_mean, norm.f0_std, norm.energy_mean, norm.energy_std)
    if init_ckpt and not (args.resume and ck_exists):
        log.line(warm_start(model, init_ckpt, lang, embed_init))
    opt = make_optimizer(model, tr)
    ema = EMA(model, tr["ema_decay"])
    mel_w = M.mel_bin_weights(model.mel_std, tr["mel_weight_mode"])
    val_batches = D.eval_batches(corpus, val_idx)
    log.line(f"Lauf {args.run}: {M.count_parameters(model) / 1e6:.2f} M Parameter, {len(train_idx)} Train-/{len(val_idx)} Val-Äußerungen, "
             f"{args.threads} Threads, {tr['max_hours']} h; Konfig {json.dumps(cfg['model'])}")

    step, epoch, next_batch, elapsed, best = 0, 0, 0, 0.0, float("inf")
    ck_path, best_path = run_dir / "ckpt_last.pt", run_dir / "ckpt_best.pt"
    if args.resume and ck_path.is_file():
        ck = torch.load(ck_path, map_location="cpu", weights_only=False)
        ts = ck["train_state"]
        model.load_state_dict(ts["raw_state_dict"])
        ema.model.load_state_dict(ck["state_dict"])
        opt.load_state_dict(ts["optimizer"])
        step, epoch, next_batch, elapsed, best = ts["step"], ts["epoch"], ts["next_batch"], ts["elapsed_s"], ts["best"]
        log.line(f"Fortgesetzt bei Schritt {step}, Epoche {epoch}, Batch {next_batch}, {elapsed / 3600:.2f} h")
    elif args.resume:
        log.line("--resume ohne vorhandenen Checkpoint: Start von vorn")

    stop = {"flag": False}

    def on_signal(signum, _frame):
        stop["flag"] = True

    signal.signal(signal.SIGTERM, on_signal)
    signal.signal(signal.SIGINT, on_signal)

    budget = tr["max_hours"] * 3600.0
    max_steps = args.max_steps
    loader = D.Prefetcher(corpus, train_idx, tr["max_frames"], tr["seed"], epoch, next_batch, max_utts=tr["max_utts"])
    params = [p for p in model.parameters() if p.requires_grad]
    t_ref = time.perf_counter()
    last_log = last_eval = last_ck = time.perf_counter()
    acc: dict[str, float] = {}
    acc_n = 0
    frames_acc = utts_acc = 0
    last_val: dict = {}

    def checkpoint(path: Path, state_ema: bool = True) -> None:
        meta = build_meta(model, norm, dict(steps=step, train_hours=elapsed / 3600, val=last_val, run=args.run))
        save_atomic({
            "config": cfg, "state_dict": ema.model.state_dict(), "meta": meta,
            "train_state": dict(raw_state_dict=model.state_dict(), optimizer=opt.state_dict(), step=step, epoch=epoch,
                                next_batch=next_batch, elapsed_s=elapsed, best=best),
        }, path)

    def run_eval() -> None:
        nonlocal best, last_val
        t0 = time.perf_counter()
        last_val = evaluate(ema.model, val_batches, norm)
        improved = last_val["val_mel_l1"] < best
        if improved:
            best = last_val["val_mel_l1"]
            checkpoint(best_path)
        log.line("VAL " + " ".join(f"{k[4:]}={v:.4f}" for k, v in last_val.items()) + f" ({time.perf_counter() - t0:.1f}s)"
                 + (" *best*" if improved else ""))
        log.metric(dict(kind="val", step=step, elapsed_s=elapsed, **last_val))

    model.train()
    done = False
    while not done:
        ep, bi, n_b, batch = loader.get()
        t_step = time.perf_counter()
        progress = max(elapsed / budget, (step / max_steps) if max_steps else 0.0)
        lr = lr_at(progress, step, tr)
        for g in opt.param_groups:
            g["lr"] = lr
        with torch.autocast("cpu", dtype=torch.bfloat16):
            out = model(batch["ids"], batch["dur"], batch["f0"], batch["voiced"], batch["energy"], teacher_forcing=True)
        loss, st = M.acoustic_loss(out, batch, mel_w, tr["loss_weights"])
        opt.zero_grad(set_to_none=True)
        loss.backward()
        gn = float(torch.nn.utils.clip_grad_norm_(params, tr["grad_clip"]))
        if not math.isfinite(gn):
            log.line(f"WARNUNG: nicht endliche Gradienten bei Schritt {step}, Schritt übersprungen")
            opt.zero_grad(set_to_none=True)
        else:
            opt.step()
            ema.update(step)
        step += 1
        epoch, next_batch = ep, bi + 1
        if next_batch >= n_b:
            epoch, next_batch = ep + 1, 0
        for k, v in st.items():
            acc[k] = acc.get(k, 0.0) + v
        acc["gn"] = acc.get("gn", 0.0) + (gn if math.isfinite(gn) else 0.0)
        acc_n += 1
        frames_acc += int(batch["mel_len"].sum())
        utts_acc += len(batch["mel_len"])
        now = time.perf_counter()
        elapsed += now - t_ref
        t_ref = now

        if now - last_log >= tr["log_every_s"]:
            dt = now - last_log
            avg = {k: v / acc_n for k, v in acc.items()}
            left = max(0.0, budget - elapsed)
            log.line(f"step {step} ep {epoch + next_batch / max(n_b, 1):.2f} | loss {avg['total']:.4f} mel {avg['mel']:.4f} "
                     f"dur {avg['dur']:.4f} pit {avg['pitch']:.4f} en {avg['energy']:.4f} | lr {lr:.2e} gn {avg['gn']:.2f} | "
                     f"{frames_acc / dt:.0f} fr/s {utts_acc / dt:.1f} utt/s | {elapsed / 3600:.2f}/{tr['max_hours']:.2f} h, Rest {left / 60:.0f} min")
            log.metric(dict(kind="train", step=step, elapsed_s=elapsed, lr=lr, frames_per_s=frames_acc / dt, **avg))
            acc, acc_n, frames_acc, utts_acc, last_log = {}, 0, 0, 0, now
        if now - last_eval >= tr["eval_every_min"] * 60:
            run_eval()
            model.train()
            last_eval = time.perf_counter()
        if now - last_ck >= tr["ckpt_every_min"] * 60:
            checkpoint(ck_path)
            last_ck = time.perf_counter()
        if stop["flag"]:
            log.line("Signal empfangen: speichere Checkpoint und beende.")
            done = True
        elif elapsed >= budget or (max_steps and step >= max_steps):
            done = True
    loader.close()
    run_eval()
    checkpoint(ck_path)
    export_inference_run(run_dir, run_dir / "am_fp16.pt", log=log.line)
    log.line(f"Fertig: {step} Schritte, {elapsed / 3600:.2f} h, bestes Val-Mel-L1 {best:.4f}")
    return 0


def export_inference_run(run_dir: Path, out: Path, which: str = "best", fp16: bool = True, log=print) -> Path:
    src = run_dir / f"ckpt_{which}.pt"
    if not src.is_file():
        src = run_dir / "ckpt_last.pt"
    ck = torch.load(src, map_location="cpu", weights_only=False)
    p = M.export_inference(ck, out, fp16=fp16)
    log(f"Export: {src.name} -> {p} ({p.stat().st_size / 1e6:.1f} MB, {'fp16' if fp16 else 'fp32'})")
    return p


# --------------------------------------------------------------------------------------------------
# Benchmark mit Zufallsdaten (Schrittzeit/Durchsatz ohne Datenabhängigkeit)
# --------------------------------------------------------------------------------------------------
def synthetic_batch(b: int, t: int, n_sym: int, seed: int = 0) -> dict[str, torch.Tensor]:
    g = torch.Generator().manual_seed(seed)
    n = max(8, t // 4)  # ~4 Frames je Symbol
    ids = torch.randint(3, n_sym, (b, n), generator=g)
    dur = torch.full((b, n), t // n, dtype=torch.long)
    dur[:, -1] += t - int(dur[0].sum())
    return dict(ids=ids, dur=dur, mel=torch.randn(b, t, 80, generator=g), mel_len=torch.full((b,), t), f0=torch.randn(b, t, generator=g),
                voiced=(torch.rand(b, t, generator=g) > 0.4).float(), energy=torch.randn(b, t, generator=g),
                ids_len=torch.full((b,), n))


def bench(cfg: dict, threads: int, frames: int = 12000, utt_frames: int = 280, steps: int = 8, warm: int = 3) -> dict:
    torch.set_num_threads(threads)
    model = M.build_acoustic_model(cfg)
    opt = make_optimizer(model, cfg["train"])
    mel_w = M.mel_bin_weights(model.mel_std, "raw")
    b = max(1, frames // utt_frames)
    batch = synthetic_batch(b, utt_frames, cfg["model"].get("n_symbols", 64))
    times, cpu = [], []
    model.train()
    for i in range(steps + warm):
        t0, c0 = time.perf_counter(), time.process_time()
        with torch.autocast("cpu", dtype=torch.bfloat16):
            out = model(batch["ids"], batch["dur"], batch["f0"], batch["voiced"], batch["energy"])
        loss, _ = M.acoustic_loss(out, batch, mel_w, cfg["train"]["loss_weights"])
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        opt.step()
        if i >= warm:
            times.append(time.perf_counter() - t0)
            cpu.append(time.process_time() - c0)
    tm, ts = float(np.mean(times)), float(np.std(times))
    fr = b * utt_frames
    return dict(threads=threads, params_m=M.count_parameters(model) / 1e6, batch_frames=fr, step_s=tm, step_std=ts,
                cpu_s=float(np.mean(cpu)), frames_per_s=fr / tm, frames_per_s_min=fr / (tm + ts), frames_per_s_max=fr / max(tm - ts, 1e-6))


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    cmd = argv.pop(0) if argv and argv[0] in ("export", "bench") else "train"
    ap = argparse.ArgumentParser(prog="python -m stimme.tts.train_am" + ("" if cmd == "train" else f" {cmd}"),
                                 description="TTS-Akustikmodell: Training / Export / Benchmark")
    if cmd == "export":
        ap.add_argument("--run", required=True)
        ap.add_argument("--which", default="best", choices=["best", "last"])
        ap.add_argument("--out", default=str(C.MODELS / "tts" / "am.pt"))
        ap.add_argument("--fp32", action="store_true")
        a = ap.parse_args(argv)
        export_inference_run(C.RUNS / a.run, Path(a.out), a.which, fp16=not a.fp32)
        return 0
    ap.add_argument("--config", default=None, help="JSON mit model/train/data (Standard: Vorgabewerte)")
    ap.add_argument("--threads", type=int, default=1)
    if cmd == "bench":
        ap.add_argument("--frames", type=int, default=12000)
        ap.add_argument("--steps", type=int, default=8)
        a = ap.parse_args(argv)
        print(json.dumps(bench(load_config(a.config), a.threads, a.frames, steps=a.steps)))
        return 0
    ap.add_argument("--run", required=True, help="Name des Laufs (runs/<NAME>/)")
    ap.add_argument("--max-hours", type=float, default=None)
    ap.add_argument("--max-steps", type=int, default=None, help="zusätzliche Schrittgrenze (Tests)")
    ap.add_argument("--resume", action="store_true")
    ap.add_argument("--data", default=None, help="Datenverzeichnis (Standard $STIMME_DATA/tts)")
    ap.add_argument("--lr", type=float, default=None)
    ap.add_argument("--lang", choices=["de", "en"], default="de", help="Text-Frontend/Symbolinventar (Standard de)")
    ap.add_argument("--init", default=None, help="Warmstart aus Akustikmodell-Checkpoint (Gewichte ohne Symbol-Einbettung)")
    ap.add_argument("--embed-init", choices=["letters", "random"], default="letters", help="Startwert der neuen Symbol-Einbettung (Warmstart)")
    return train(ap.parse_args(argv))


if __name__ == "__main__":
    raise SystemExit(main())
