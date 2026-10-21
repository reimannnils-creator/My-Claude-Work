"""CTC-Training des TTS-Aligners (ARCHITEKTUR §7).

    python -m stimme.tts.train_aligner --run aligner1 --threads 2 --max-hours 0.75 [--resume]

* Ziel: ``wrap_ids(text_to_ids(text))`` (inkl. ``<sp>``/Pausensymbole), Eingabe rohe Log-Mel aus ``tts/mel.f16``.
* Längensortierte Batches nach Frame-Budget, bf16-Autocast, CTC-Loss in fp32, zeitbasierter LR-Plan
  (Warmup + Cosine über ``--max-hours`` Wall-Clock), atomare Checkpoints, SIGTERM-sicher, ``--resume``.
* Überwacht: CTC-Loss (je Zieltoken) und Greedy-Phonem-Fehlerrate (PER) auf Val.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import signal
import sys
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

from stimme import config as C
from stimme.tts.extract_durations import NEG, DeriveConfig, ctc_viterbi, derive_durations, token_spans
from stimme.tts.aligner import (
    KIND_NORMAL,
    symbol_kinds,
    DEFAULT_CONFIG,
    BLANK,
    build_aligner,
    count_parameters,
    edit_distance,
    greedy_collapse,
    load_mel_stats,
    set_language,
    sp_id,
    text_api,
    wrap_ids,
)


# --------------------------------------------------------------------------------------------------
# Daten
# --------------------------------------------------------------------------------------------------
class AlignData:
    """Manifest + Mel-Memmap + Zielsequenzen einer Datenwurzel (``$STIMME_DATA/tts`` oder Testverzeichnis)."""

    def __init__(self, data_dir: Path, subset: int = 0, log=print):
        self.dir = Path(data_dir)
        self.records = [json.loads(l) for l in open(self.dir / "manifest.jsonl", encoding="utf-8") if l.strip()]
        n_total = sum(r["n_frames"] for r in self.records)
        mel = np.memmap(self.dir / "mel.f16", dtype=np.float16, mode="r")
        n_mels = C.TTS.n_mels
        assert mel.size % n_mels == 0, "mel.f16 hat keine Vielfaches-von-80-Länge"
        self.mel = mel.reshape(-1, n_mels)
        if self.mel.shape[0] < n_total:
            raise RuntimeError(f"mel.f16 hat {self.mel.shape[0]} Frames, Manifest erwartet {n_total}")
        try:
            self.meta = json.load(open(self.dir / "meta.json", encoding="utf-8"))
        except FileNotFoundError:
            self.meta = {}
        api = text_api()
        t2i = api.text_to_ids
        self.ids: list[list[int]] = []
        t0 = time.time()
        for r in self.records:
            base = r["ids"] if "ids" in r else t2i(r["text"])
            self.ids.append(wrap_ids(base))
        log(f"Ziele: {len(self.ids)} Äußerungen tokenisiert in {time.time() - t0:.1f}s")
        self.idx_train = [i for i, r in enumerate(self.records) if r.get("split") == "train"]
        self.idx_val = [i for i, r in enumerate(self.records) if r.get("split") == "val"]
        if subset:
            self.idx_train = self.idx_train[:subset]
        if not self.idx_val:  # winzige Testdaten ohne Val-Split
            self.idx_val = self.idx_train[: max(1, len(self.idx_train) // 10)]

    def mel_of(self, i: int) -> np.ndarray:
        r = self.records[i]
        return np.asarray(self.mel[r["mel_offset"] : r["mel_offset"] + r["n_frames"]], dtype=np.float32)

    def feasible(self, i: int) -> bool:
        """CTC braucht mindestens L + (#gleiche Nachbarn) Frames."""
        y = self.ids[i]
        need = len(y) + sum(1 for a, b in zip(y[:-1], y[1:]) if a == b)
        return self.records[i]["n_frames"] >= need

    def stats_sample(self, idx: list[int], n: int = 300, seed: int = 0) -> tuple[np.ndarray, np.ndarray]:
        rng = np.random.default_rng(seed)
        pick = rng.choice(idx, size=min(n, len(idx)), replace=False)
        x = np.concatenate([self.mel_of(int(i)) for i in pick], axis=0)
        return x.mean(0), x.std(0)


def make_batches(lengths: np.ndarray, idx: list[int], max_frames: int, rng: np.random.Generator,
                 ascending: bool = False, max_bs: int = 160) -> list[list[int]]:
    """Längensortierte Batches (Frame-Budget = B * max_len); Batchreihenfolge gemischt oder aufsteigend (SortaGrad)."""
    idx = np.asarray(idx)
    key = lengths[idx] * (1.0 + rng.uniform(-0.08, 0.08, size=len(idx)))
    order = idx[np.argsort(key)]
    batches, cur, cur_max = [], [], 0
    for i in order:
        li = int(lengths[i])
        new_max = max(cur_max, li)
        if cur and ((len(cur) + 1) * new_max > max_frames or len(cur) >= max_bs):
            batches.append(cur)
            cur, new_max = [], li
        cur.append(int(i))
        cur_max = new_max
    if cur:
        batches.append(cur)
    if not ascending:
        perm = rng.permutation(len(batches))
        batches = [batches[j] for j in perm]
    return batches


def collate(data: AlignData, batch: list[int]):
    t_max = max(data.records[i]["n_frames"] for i in batch)
    x = np.zeros((len(batch), t_max, C.TTS.n_mels), dtype=np.float32)
    lens, tgt, tl = [], [], []
    for b, i in enumerate(batch):
        m = data.mel_of(i)
        x[b, : len(m)] = m
        lens.append(len(m))
        tgt.extend(data.ids[i])
        tl.append(len(data.ids[i]))
    return (torch.from_numpy(x), torch.tensor(lens, dtype=torch.long),
            torch.tensor(tgt, dtype=torch.long), torch.tensor(tl, dtype=torch.long))


@torch.no_grad()
def dense_labels(logits: torch.Tensor, lens: torch.Tensor, ids_list: list[list[int]], kinds: np.ndarray,
                 mel: torch.Tensor | None = None) -> torch.Tensor:
    """Dichte Frame-Ziele (Token-ID je Frame, -100 = ignorieren) aus dem Viterbi-Alignment des aktuellen CTC-Zustands.

    Dauern wie bei der Extraktion (Mel-Fluss-Grenzen in der Spitzenlücke, Pausen/Marker gestaucht). Nicht ausrichtbar -> ignoriert.
    """
    lp = F.log_softmax(logits.detach().float(), dim=-1).numpy()
    out = np.full(logits.shape[:2], -100, dtype=np.int64)
    cfg = DeriveConfig(method="flux" if mel is not None else "mid", collapse_pauses=mel is not None)
    for b, ids in enumerate(ids_list):
        n_f = int(lens[b])
        path, score = ctc_viterbi(lp[b, :n_f], ids)
        if score < NEG / 2:
            continue
        first, last = token_spans(path, len(ids))
        dur = derive_durations(first, last, n_f, kinds[np.asarray(ids)], mel[b, :n_f].numpy() if mel is not None else None, cfg)
        out[b, :n_f] = np.repeat(np.asarray(ids), dur)
    return torch.from_numpy(out)


def ctc_loss_per_token(logits: torch.Tensor, lens, tgt, tl) -> torch.Tensor:
    lp = F.log_softmax(logits.float(), dim=-1).transpose(0, 1)
    loss = F.ctc_loss(lp, tgt, lens, tl, blank=BLANK, reduction="sum", zero_infinity=True)
    return loss / tl.sum()


@torch.no_grad()
def evaluate(model, data: AlignData, idx: list[int], max_frames: int = 20000) -> dict:
    """Val-CTC-Loss (je Token) und Greedy-Phonemfehlerrate (Levenshtein/Zielänge)."""
    model.eval()
    lengths = np.array([r["n_frames"] for r in data.records])
    batches = make_batches(lengths, idx, max_frames, np.random.default_rng(0), ascending=True)
    tot_loss, tot_tok, errs, n_ref = 0.0, 0, 0, 0
    for batch in batches:
        x, lens, tgt, tl = collate(data, batch)
        with torch.autocast("cpu", dtype=torch.bfloat16):
            logits = model(x, lens)
        tot_loss += float(ctc_loss_per_token(logits, lens, tgt, tl)) * int(tl.sum())
        tot_tok += int(tl.sum())
        am = logits.float().argmax(-1).numpy()
        for b, i in enumerate(batch):
            hyp = greedy_collapse(am[b, : int(lens[b])])
            ref = data.ids[i]
            errs += edit_distance(hyp, ref)
            n_ref += len(ref)
    model.train()
    return {"val_loss": tot_loss / max(tot_tok, 1), "val_per": errs / max(n_ref, 1), "n_val": len(idx)}


# --------------------------------------------------------------------------------------------------
# Hilfen
# --------------------------------------------------------------------------------------------------
def atomic_save(obj, path: Path) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    torch.save(obj, tmp)
    os.replace(tmp, path)


def lr_at(step: int, frac: float, peak: float, warmup_steps: int, floor: float = 0.02) -> float:
    """Warmup in Schritten, danach Cosine über den **Zeit**anteil ``frac`` (0..1)."""
    w = min(1.0, (step + 1) / max(warmup_steps, 1))
    cos = floor + (1 - floor) * 0.5 * (1 + math.cos(math.pi * min(max(frac, 0.0), 1.0)))
    return peak * w * cos


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="CTC-Aligner für das TTS-Akustikmodell trainieren")
    ap.add_argument("--run", required=True, help="Name des Laufs (runs/NAME)")
    ap.add_argument("--threads", type=int, default=2)
    ap.add_argument("--max-hours", type=float, default=0.75, help="Wall-Clock-Budget; plant den LR-Verlauf")
    ap.add_argument("--resume", action="store_true")
    ap.add_argument("--data-dir", default=str(C.TTS_DATA))
    ap.add_argument("--runs-dir", default=str(C.RUNS))
    ap.add_argument("--batch-frames", type=int, default=12000)
    ap.add_argument("--lr", type=float, default=1.5e-3)
    ap.add_argument("--warmup-steps", type=int, default=150)
    ap.add_argument("--weight-decay", type=float, default=0.01)
    ap.add_argument("--clip", type=float, default=5.0)
    ap.add_argument("--seed", type=int, default=1234)
    ap.add_argument("--subset", type=int, default=0, help="nur die ersten N Train-Äußerungen (Tests)")
    ap.add_argument("--max-steps", type=int, default=0, help="harter Schrittdeckel (Smoke-Tests)")
    ap.add_argument("--eval-every-s", type=float, default=300.0)
    ap.add_argument("--ckpt-every-s", type=float, default=300.0)
    ap.add_argument("--log-every-s", type=float, default=30.0)
    ap.add_argument("--n-symbols", type=int, default=0, help="Standard: N_SYMBOLS aus stimme.text")
    ap.add_argument("--d-model", type=int, default=DEFAULT_CONFIG["d_model"])
    ap.add_argument("--layers", type=int, default=DEFAULT_CONFIG["n_layers"])
    ap.add_argument("--heads", type=int, default=DEFAULT_CONFIG["n_heads"])
    ap.add_argument("--c-front", type=int, default=DEFAULT_CONFIG["c_front"])
    ap.add_argument("--stride", type=int, default=DEFAULT_CONFIG["stride"])
    ap.add_argument("--dropout", type=float, default=DEFAULT_CONFIG["dropout"])
    ap.add_argument("--lang", choices=["de", "en"], default="de", help="Text-Frontend/Symbolinventar (Standard de)")
    ap.add_argument("--init", default=None,
                    help="Warmstart: Gewichte aus einem Aligner-Checkpoint übernehmen (Tensoren mit anderer Form, z. B. der Ausgabekopf "
                         "bei anderem Symbolinventar, bleiben neu; Mel-Statistik kommt aus den Daten)")
    ap.add_argument("--aux-ce", type=float, default=0.0,
                    help="Gewicht des dichten Hilfsverlusts (Frame-Klassifikator mit Zielen aus dem eigenen Viterbi-Alignment)")
    args = ap.parse_args(argv)
    set_language(args.lang)

    torch.set_num_threads(args.threads)
    torch.manual_seed(args.seed)
    run = Path(args.runs_dir) / args.run
    run.mkdir(parents=True, exist_ok=True)
    logf = open(run / "log.txt", "a", encoding="utf-8")

    def log(msg: str) -> None:
        line = f"[{time.strftime('%H:%M:%S')}] {msg}"
        print(line, flush=True)
        logf.write(line + "\n")
        logf.flush()

    stop = {"flag": False}
    signal.signal(signal.SIGTERM, lambda *_: stop.__setitem__("flag", True))
    signal.signal(signal.SIGINT, lambda *_: stop.__setitem__("flag", True))

    data = AlignData(Path(args.data_dir), subset=args.subset, log=log)
    api = text_api()
    n_symbols = args.n_symbols or api.N_SYMBOLS or (max(max(x) for x in data.ids) + 1)
    bad = [i for i in data.idx_train if not data.feasible(i)]
    if bad:
        log(f"WARNUNG: {len(bad)} Train-Äußerungen CTC-infeasibel (zu wenige Frames) -> ausgelassen: {bad[:10]}")
        badset = set(bad)
        data.idx_train = [i for i in data.idx_train if i not in badset]
    assert all(min(x) >= 1 for x in data.ids), "Ziel enthält ID 0 (=Blank/<pad>)"
    assert max(max(x) for x in data.ids) < n_symbols, "Ziel-ID >= n_symbols"
    lengths = np.array([r["n_frames"] for r in data.records])
    log(f"Daten: train {len(data.idx_train)}, val {len(data.idx_val)} Äußerungen, "
        f"{lengths[data.idx_train].sum() / 86.13 / 3600:.2f} h Train, n_symbols={n_symbols}, <sp>={sp_id()}")

    cfg = dict(DEFAULT_CONFIG, n_symbols=n_symbols, d_model=args.d_model, n_layers=args.layers,
               n_heads=args.heads, c_front=args.c_front, stride=args.stride, dropout=args.dropout,
               aux_head=args.aux_ce > 0)
    model = build_aligner(cfg)
    stats = load_mel_stats(data.meta)
    stats_src = "meta.json"
    if stats is None:
        stats = data.stats_sample(data.idx_train)
        stats_src = "Stichprobe (meta.json ohne Mel-Mean/Std)"
    model.set_stats(*stats)
    if args.init and not (args.resume and (run / "ckpt_last.pt").exists()):
        src = torch.load(args.init, map_location="cpu", weights_only=False)["state_dict"]
        own = model.state_dict()
        take = {k: v for k, v in src.items() if k in own and own[k].shape == v.shape and k not in ("feat_mean", "feat_std")}
        model.load_state_dict(take, strict=False)
        skipped = sorted(set(own) - set(take))
        log(f"Warmstart aus {args.init}: {len(take)}/{len(own)} Tensoren übernommen, neu: {skipped}")
    log(f"Modell: {count_parameters(model) / 1e6:.2f} M Parameter, cfg={cfg}, Mel-Stats aus {stats_src}")

    decay, no_decay = [], []
    for n, p in model.named_parameters():
        (decay if p.ndim >= 2 else no_decay).append(p)
    opt = torch.optim.AdamW([{"params": decay, "weight_decay": args.weight_decay},
                             {"params": no_decay, "weight_decay": 0.0}], lr=args.lr, betas=(0.9, 0.98))

    state = {"step": 0, "epoch": 0, "bpos": 0, "elapsed": 0.0, "best_per": 9.9, "frames_epoch": 0}
    if args.resume and (run / "ckpt_last.pt").exists():
        ck = torch.load(run / "ckpt_last.pt", map_location="cpu", weights_only=False)
        miss = model.load_state_dict(ck["state_dict"], strict=False)
        if miss.missing_keys or miss.unexpected_keys:
            log(f"Resume: Gewichte teilweise geladen (fehlend {miss.missing_keys}, überzählig {miss.unexpected_keys})")
        try:
            opt.load_state_dict(ck["opt"])
        except ValueError:
            log("Resume: Optimizer-State passt nicht (neue Parameter) -> Adam neu initialisiert")
        state.update(ck["train_state"])
        log(f"Resume: Schritt {state['step']}, Epoche {state['epoch']}, Batch {state['bpos']}, "
            f"{state['elapsed'] / 60:.1f} min bereits trainiert")

    def make_ckpt(kind: str) -> dict:
        return {
            "config": {"model": cfg, "features": {"n_mels": C.TTS.n_mels, "sr": C.TTS.sr, "hop": C.TTS.hop}},
            "state_dict": model.state_dict(),
            "opt": opt.state_dict(),
            "train_state": dict(state),
            "meta": {
                "feat_mean": model.feat_mean.tolist(), "feat_std": model.feat_std.tolist(),
                "n_symbols": n_symbols, "blank": BLANK, "sp_id": sp_id(), "kind": kind, "lang": args.lang,
                "val_per": state.get("last_per"), "step": state["step"], "stride_frames": 1,
            },
        }

    total_s = args.max_hours * 3600.0
    metrics = open(run / "metrics.jsonl", "a", encoding="utf-8")
    model.train()
    t_start = time.time() - state["elapsed"]
    last_log = last_eval = last_ckpt = time.time()
    run_loss, run_n, run_frames, run_gn, run_aux = 0.0, 0, 0, 0.0, 0.0
    kinds = symbol_kinds(api.SYMBOLS, n_symbols)
    done = False
    while not done:
        ep = state["epoch"]
        batches = make_batches(lengths, data.idx_train, args.batch_frames,
                               np.random.default_rng(args.seed + 1000 * ep), ascending=(ep == 0))
        if state["bpos"] and state.get("frames_epoch"):  # Resume auch bei geänderter Batchgröße: Position über Frames
            acc, k = 0, 0
            while k < len(batches) and acc < state["frames_epoch"]:
                acc += int(lengths[batches[k]].sum())
                k += 1
            state["bpos"] = k
        for bi in range(state["bpos"], len(batches)):
            elapsed = time.time() - t_start
            state["elapsed"] = elapsed
            frac = elapsed / total_s
            if frac >= 1.0 or stop["flag"] or (args.max_steps and state["step"] >= args.max_steps):
                done = True
                break
            lr = lr_at(state["step"], frac, args.lr, args.warmup_steps)
            for g in opt.param_groups:
                g["lr"] = lr
            x, lens, tgt, tl = collate(data, batches[bi])
            with torch.autocast("cpu", dtype=torch.bfloat16):
                if args.aux_ce > 0:
                    logits, aux = model(x, lens, return_aux=True)
                else:
                    logits, aux = model(x, lens), None
            loss = ctc_loss_per_token(logits, lens, tgt, tl)
            if aux is not None:
                labels = dense_labels(logits, lens, [data.ids[i] for i in batches[bi]], kinds, x)
                aux_loss = F.cross_entropy(aux.float().reshape(-1, aux.shape[-1]), labels.reshape(-1), ignore_index=-100)
                run_aux += float(aux_loss.detach())
                loss = loss + args.aux_ce * aux_loss
            opt.zero_grad(set_to_none=True)
            loss.backward()
            gn = float(torch.nn.utils.clip_grad_norm_(model.parameters(), args.clip))
            if math.isfinite(gn):
                opt.step()
            state["step"] += 1
            state["bpos"] = bi + 1
            state["frames_epoch"] = state["frames_epoch"] + int(lens.sum()) if bi > 0 else int(lens.sum())
            run_loss += float(loss.detach()) - (args.aux_ce * float(aux_loss.detach()) if aux is not None else 0.0)
            run_gn += gn if math.isfinite(gn) else 0.0
            run_n += 1
            run_frames += int(lens.sum())
            now = time.time()
            if now - last_log >= args.log_every_s:
                dt = now - last_log
                rec = {"step": state["step"], "epoch": ep, "loss": run_loss / run_n, "lr": lr, "gnorm": run_gn / run_n,
                       "frames_per_s": run_frames / dt, "elapsed_min": elapsed / 60, "aux_ce": run_aux / run_n}
                metrics.write(json.dumps(rec) + "\n")
                metrics.flush()
                eta = max(total_s - elapsed, 0) / 60
                log(f"ep {ep} step {state['step']} batch {bi + 1}/{len(batches)} loss {rec['loss']:.3f} "
                    f"lr {lr:.2e} gn {rec['gnorm']:.2f} aux {rec['aux_ce']:.2f} {rec['frames_per_s']:.0f} fr/s, Rest {eta:.1f} min")
                run_loss, run_n, run_frames, run_gn, run_aux, last_log = 0.0, 0, 0, 0.0, 0.0, now
            if now - last_eval >= args.eval_every_s:
                ev = evaluate(model, data, data.idx_val)
                state["last_per"] = ev["val_per"]
                metrics.write(json.dumps({"step": state["step"], "elapsed_min": elapsed / 60, **ev}) + "\n")
                metrics.flush()
                log(f"VAL step {state['step']}: loss {ev['val_loss']:.3f}  PER {ev['val_per'] * 100:.2f}%")
                if ev["val_per"] < state["best_per"]:
                    state["best_per"] = ev["val_per"]
                    atomic_save(make_ckpt("best"), run / "ckpt_best.pt")
                last_eval = time.time()
            if now - last_ckpt >= args.ckpt_every_s:
                atomic_save(make_ckpt("last"), run / "ckpt_last.pt")
                last_ckpt = time.time()
        else:
            state["epoch"] += 1
            state["bpos"] = 0
            state["frames_epoch"] = 0
            log(f"Epoche {ep} beendet (Schritt {state['step']})")

    ev = evaluate(model, data, data.idx_val)
    state["last_per"] = ev["val_per"]
    metrics.write(json.dumps({"step": state["step"], "elapsed_min": state["elapsed"] / 60, "final": True, **ev}) + "\n")
    log(f"FINAL step {state['step']}: val loss {ev['val_loss']:.3f}  PER {ev['val_per'] * 100:.2f}%  "
        f"({state['elapsed'] / 60:.1f} min, {'abgebrochen' if stop['flag'] else 'Budget erreicht'})")
    if ev["val_per"] < state["best_per"]:
        state["best_per"] = ev["val_per"]
        atomic_save(make_ckpt("best"), run / "ckpt_best.pt")
    atomic_save(make_ckpt("last"), run / "ckpt_last.pt")
    if not (run / "ckpt_best.pt").exists():
        atomic_save(make_ckpt("best"), run / "ckpt_best.pt")
    metrics.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
