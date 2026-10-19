"""Evaluation für STT: WER/CER (Levenshtein, bit-parallel), greedy-CTC-Dekodierung, Checkpoint-Auswertung.

``wer``/``cer`` sind Korpus-Raten (Σ Fehler / Σ Referenzlänge). Greedy-Dekodierung ist hier bewusst eigenständig
(nur Argmax), unabhängig von ``stimme.stt.decoder``.

CLI: ``python -m stimme.stt.eval --ckpt PFAD [--split dev|test] [--n 1000] [--threads 2] [--examples 8]``
"""
from __future__ import annotations

import argparse
import time
from collections import defaultdict
from typing import Sequence

import numpy as np
import torch


def edit_distance(a: Sequence, b: Sequence) -> int:
    """Levenshtein-Distanz (Einheitskosten) per Myers/Hyyrö-Bitvektor mit Python-Ganzzahlen.

    O(len(b) * len(a)/64) statt O(len(a)*len(b)); funktioniert für Strings und beliebige Token-Listen.
    """
    if len(a) > len(b):
        a, b = b, a
    m = len(a)
    if m == 0:
        return len(b)
    peq: dict = {}
    for i, c in enumerate(a):
        peq[c] = peq.get(c, 0) | (1 << i)
    mask = (1 << m) - 1
    last = 1 << (m - 1)
    pv, mv, score = mask, 0, m
    for c in b:
        eq = peq.get(c, 0)
        xv = eq | mv
        xh = (((eq & pv) + pv) ^ pv) | eq
        ph = mv | (~(xh | pv) & mask)
        mh = pv & xh
        if ph & last:
            score += 1
        elif mh & last:
            score -= 1
        ph = ((ph << 1) | 1) & mask
        mh = (mh << 1) & mask
        pv = mh | (~(xv | ph) & mask)
        mv = ph & xv
    return score


def _rate(errors: int, total: int) -> float:
    return errors / total if total else (0.0 if errors == 0 else float("inf"))


def wer(refs: Sequence[str], hyps: Sequence[str]) -> float:
    """Wortfehlerrate über das ganze Korpus."""
    assert len(refs) == len(hyps)
    err = tot = 0
    for r, h in zip(refs, hyps):
        rw, hw = r.split(), h.split()
        err += edit_distance(rw, hw)
        tot += len(rw)
    return _rate(err, tot)


def cer(refs: Sequence[str], hyps: Sequence[str]) -> float:
    """Zeichenfehlerrate über das ganze Korpus (Leerzeichen zählen als Zeichen)."""
    assert len(refs) == len(hyps)
    err = tot = 0
    for r, h in zip(refs, hyps):
        err += edit_distance(r, h)
        tot += len(r)
    return _rate(err, tot)


def greedy_ids(logits: torch.Tensor, out_len: torch.Tensor) -> list[list[int]]:
    """Argmax je Frame, Wiederholungen zusammenfassen, Blank (0) entfernen."""
    best = logits.argmax(-1).cpu().numpy()
    res = []
    for b, n in enumerate(out_len.tolist()):
        seq = best[b, :n]
        if n == 0:
            res.append([])
            continue
        keep = np.empty(n, dtype=bool)
        keep[0] = True
        keep[1:] = seq[1:] != seq[:-1]
        keep &= seq != 0
        res.append(seq[keep].tolist())
    return res


@torch.no_grad()
def _run_batches(model, batches: list[dict], tokenizer, bf16: bool):
    from stimme.stt.model import ctc_loss_sum

    was_training = model.training
    model.eval()
    out: list[tuple[int, str]] = []
    loss_sum, n_tok = 0.0, 0
    for b in batches:
        with torch.autocast("cpu", dtype=torch.bfloat16, enabled=bf16):
            logits, ol = model(b["x"], b["x_len"])
        logits = logits.float()
        if "y" in b:
            loss_sum += float(ctc_loss_sum(logits, ol, b["y"], b["y_len"]))
            n_tok += int(b["y_len"].sum())
        for idx, ids in zip(b["idx"].tolist(), greedy_ids(logits, ol)):
            out.append((idx, tokenizer.decode(ids)))
    model.train(was_training)
    return out, (loss_sum / n_tok if n_tok else float("nan"))


def transcribe_batches(model, batches: list[dict], tokenizer, bf16: bool = True) -> list[tuple[int, str]]:
    """Greedy-Hypothesen je Batch; Rückgabe: (Korpus-Index, Text)."""
    return _run_batches(model, batches, tokenizer, bf16)[0]


def evaluate(model, corpus, batches: list[dict], tokenizer, bf16: bool = True) -> dict:
    out, ctc_per_tok = _run_batches(model, batches, tokenizer, bf16)
    hyp = dict(out)
    idxs = sorted(hyp)
    refs = [corpus.text[i] for i in idxs]
    hyps = [hyp[i] for i in idxs]
    return {"cer": cer(refs, hyps), "wer": wer(refs, hyps), "ctc": ctc_per_tok, "n": len(idxs), "idx": idxs,
            "refs": refs, "hyps": hyps}


def per_speaker(corpus, res: dict) -> dict[str, dict]:
    groups = defaultdict(lambda: ([], []))
    for i, r, h in zip(res["idx"], res["refs"], res["hyps"]):
        groups[corpus.speaker[i]][0].append(r)
        groups[corpus.speaker[i]][1].append(h)
    return {s: {"n": len(v[0]), "cer": cer(*v), "wer": wer(*v)} for s, v in sorted(groups.items())}


def main():
    from stimme.config import MODELS, STT_DATA
    from stimme.stt.data import STTCorpus, eval_batches, load_tokenizer
    from stimme.stt.model import load_inference

    p = argparse.ArgumentParser(description="Greedy-Evaluation eines STT-Checkpoints")
    p.add_argument("--ckpt", default=str(MODELS / "stt" / "model.pt"))
    p.add_argument("--data-dir", default=str(STT_DATA))
    p.add_argument("--split", default="dev")
    p.add_argument("--n", type=int, default=0, help="0 = alle")
    p.add_argument("--threads", type=int, default=2)
    p.add_argument("--examples", type=int, default=8)
    p.add_argument("--bpe", default=None)
    p.add_argument("--no-bf16", action="store_true")
    a = p.parse_args()
    torch.set_num_threads(a.threads)
    model, meta = load_inference(a.ckpt)
    bpe = a.bpe or meta.get("bpe_src") or str(STT_DATA / meta.get("bpe_file", "bpe.json"))
    tok = load_tokenizer(bpe)
    corpus = STTCorpus(a.data_dir, a.split, tok, model.strides, max_frames=100000)
    idx = np.arange(corpus.n) if not a.n else np.random.default_rng(0).permutation(corpus.n)[: a.n]
    idx = np.sort(idx)
    t0 = time.time()
    res = evaluate(model, corpus, eval_batches(corpus, idx), tok, bf16=not a.no_bf16)
    dt = time.time() - t0
    audio_s = float(corpus.n_frames[idx].sum()) / 100
    print(f"{a.split}: n={res['n']}  CER {res['cer']*100:.2f}%  WER {res['wer']*100:.2f}%  "
          f"({audio_s:.0f} s Audio in {dt:.1f} s = {audio_s/dt:.0f}x Echtzeit)")
    for s, d in per_speaker(corpus, res).items():
        print(f"  Sprecher {s:>8}: n={d['n']:4d}  CER {d['cer']*100:5.2f}%  WER {d['wer']*100:5.2f}%")
    for r, h in list(zip(res["refs"], res["hyps"]))[: a.examples]:
        print(f"  REF: {r}\n  HYP: {h}\n")


if __name__ == "__main__":
    main()
