#!/usr/bin/env python
"""Sucht lm_weight / word_bonus / beam (/ oov_penalty) für den CTC-Beam-Search-Decoder auf gespeicherten Log-Posteriors.

Eingabe: npz mit ``refs`` (Array normalisierter Referenztexte) und ``logp_000, logp_001, ...`` ([T, V]-Arrays, ln-Posteriors).
Erzeugen aus einem Modell:  ``save_logposteriors(pfad, [logp, ...], [ref, ...])`` (diese Datei ist auch als Modul importierbar,
z. B. ``runpy`` / ``importlib``).

Beispiele::

    # Gitter oder Koordinatensuche auf echten Dev-Posteriors (schreibt decode.json für Recognizer)
    python scripts/tune_decoder.py --logp $STIMME_DATA/runs/stt1/dev_logp.npz --bpe $STIMME_DATA/stt/bpe.json \\
        --lm $STIMME_DATA/text/lm.bin --n 300 --search coord --out $STIMME_DATA/runs/stt1/decode.json
    # Selbsttest mit synthetischen Posteriors
    python scripts/tune_decoder.py --selftest

Ausgabe: WER-Tabelle (greedy, Beam ohne LM, jede Gitterzelle), bestes Parameter-Set (JSON: beam_size, lm_weight, word_bonus,
token_prune, oov_penalty, top_k) und Zeit je Äusserung. Ein Prozess, keine Threads.
"""
from __future__ import annotations

import argparse
import itertools
import json
import random
import sys
import time
from pathlib import Path
from typing import Sequence

import numpy as np

from stimme.stt.decoder import CTCBeamSearch, greedy_decode

try:
    from stimme.stt.eval import wer as _wer  # type: ignore
except Exception:  # eval.py gehört dem STT-Modell-Agenten; Rückfall: eigene kleine Implementierung
    _wer = None


def _edit(a: list, b: list) -> int:
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cur = [i]
        for j, y in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x != y)))
        prev = cur
    return prev[-1]


def wer(refs: Sequence[str], hyps: Sequence[str]) -> float:
    """Korpus-WER (Σ Wortfehler / Σ Referenzwörter)."""
    if _wer is not None:
        return float(_wer(list(refs), list(hyps)))
    err = sum(_edit(r.split(), h.split()) for r, h in zip(refs, hyps))
    return err / max(sum(len(r.split()) for r in refs), 1)


# ------------------------------------------------------------------------------ Datei ----
def save_logposteriors(path, logps: Sequence[np.ndarray], refs: Sequence[str], dtype=np.float16) -> None:
    """Speichert Log-Posteriors (Liste von [T,V]) und Referenzen als npz."""
    arrays = {f"logp_{i:05d}": np.asarray(lp, dtype=dtype) for i, lp in enumerate(logps)}
    np.savez_compressed(path, refs=np.array(list(refs)), **arrays)


def load_logposteriors(path) -> tuple[list[np.ndarray], list[str]]:
    with np.load(path, allow_pickle=False) as z:
        refs = [str(r) for r in z["refs"]]
        keys = sorted(k for k in z.files if k.startswith("logp_"))
        logps = [z[k].astype(np.float32) for k in keys]
    if len(logps) != len(refs):
        raise ValueError(f"{len(logps)} Posterior-Arrays, aber {len(refs)} Referenzen")
    return logps, refs


# ----------------------------------------------------------------- synthetische Daten ----
def synth_logp(ids: Sequence[int], v: int, rng: random.Random, boost: float = 4.0, noise: float = 1.0, p_swap: float = 0.15,
               margin: float = 0.7, gap: tuple[int, int] = (0, 2)) -> np.ndarray:
    """Schwaches 'akustisches Modell': Pfad aus ids mit Blanks/Wiederholungen, Logits = boost auf dem Label + Rauschen.
    Mit Wahrscheinlichkeit p_swap bekommt ein Token-Frame ein benachbartes Token als Verwechsler, der um ``margin`` Logits
    stärker ist als das wahre Token (Akustik liegt knapp falsch, das LM kann es korrigieren)."""
    labels: list[int] = [0, 0]
    alts: dict[int, int] = {}
    prev = None
    for t in ids:
        g = rng.randint(*gap)
        if t == prev:
            g = max(g, 1)
        labels += [0] * g
        n_fr = rng.randint(1, 2)
        if rng.random() < p_swap:
            alt = min(max(t + rng.choice((-1, 1)), 1), v - 1)
            for k in range(n_fr):
                alts[len(labels) + k] = alt
        labels += [t] * n_fr
        prev = t
    labels += [0, 0]
    nrng = np.random.default_rng(rng.randint(0, 2**31 - 1))
    n = len(labels)
    logits = nrng.normal(0.0, noise, size=(n, v))
    for i, lab in enumerate(labels):
        logits[i, lab] += boost + (2.0 if lab == 0 else 0.0)
        if i in alts:
            logits[i, lab] -= margin
            logits[i, alts[i]] += boost
    logits -= logits.max(axis=1, keepdims=True)
    return (logits - np.log(np.exp(logits).sum(axis=1, keepdims=True))).astype(np.float32)


# -------------------------------------------------------------------------- Auswertung ----
def evaluate(logps: Sequence[np.ndarray], refs: Sequence[str], tokenizer, lm, params: dict) -> tuple[float, float]:
    """WER und Sekunden je Äusserung für einen Parametersatz (lm=None -> Beam ohne LM)."""
    dec = CTCBeamSearch(tokenizer, lm, **params)
    t0 = time.perf_counter()
    hyps = [dec.decode(lp).text for lp in logps]
    return wer(refs, hyps), (time.perf_counter() - t0) / max(len(logps), 1)


DEFAULT_GRID = {
    "lm_weight": [0.0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.3],
    "word_bonus": [-1.0, 0.0, 0.5, 1.0, 1.5, 2.0, 3.0],
    "beam_size": [24],
    "oov_penalty": [-3.0, -5.0, -7.0],
    "oov_char_penalty": [0.0, -0.5, -1.0],
}


def tune(logps, refs, tokenizer, lm, grid: dict | None = None, search: str = "coord", base: dict | None = None,
         rounds: int = 2, verbose: bool = True) -> dict:
    """Gitter-/Koordinatensuche. Rückgabe: {"best": {...}, "wer": float, "table": [...], "greedy_wer": float}."""
    grid = {**DEFAULT_GRID, **(grid or {})}
    cur = {"beam_size": grid["beam_size"][-1], "lm_weight": 0.5, "word_bonus": 1.0, "oov_penalty": -5.0, "oov_char_penalty": -0.5,
           "token_prune": -10.0, "top_k": 20}
    cur.update(base or {})
    table: list[dict] = []
    seen: dict[tuple, float] = {}

    def run(p: dict) -> float:
        key = tuple(sorted(p.items()))
        if key not in seen:
            w, sec = evaluate(logps, refs, tokenizer, lm, p)
            seen[key] = w
            table.append({**p, "wer": round(w, 5), "sec_per_utt": round(sec, 4)})
            if verbose:
                print(f"  beam={p['beam_size']:<3} lm_w={p['lm_weight']:<4} bonus={p['word_bonus']:<4} oov={p['oov_penalty']:<5} "
                      f"oov_char={p['oov_char_penalty']:<5} WER={w * 100:6.2f} %  ({sec * 1000:.0f} ms/Äusserung)", flush=True)
        return seen[key]

    greedy = wer(refs, [greedy_decode(lp, tokenizer).text for lp in logps])
    no_lm_params = {**cur, "lm_weight": 0.0, "word_bonus": 0.0}
    no_lm, no_lm_sec = evaluate(logps, refs, tokenizer, None, no_lm_params)
    if verbose:
        print(f"greedy WER = {greedy * 100:.2f} %\nBeam ohne LM WER = {no_lm * 100:.2f} % ({no_lm_sec * 1000:.0f} ms/Äusserung)", flush=True)
    if lm is None:
        return {"best": no_lm_params, "wer": no_lm, "table": table, "greedy_wer": greedy, "beam_no_lm_wer": no_lm}
    keys = ["lm_weight", "word_bonus", "oov_penalty", "oov_char_penalty", "beam_size"]
    if search == "grid":
        best_w, best = float("inf"), dict(cur)
        for combo in itertools.product(*(grid[k] for k in keys)):
            p = {**cur, **dict(zip(keys, combo))}
            w = run(p)
            if w < best_w - 1e-12:
                best_w, best = w, p
    else:  # Koordinatensuche: je Parameter 1-D-Sweep, mehrere Runden
        best = dict(cur)
        best_w = run(best)
        for rnd in range(rounds):
            improved = False
            for k in keys:
                for val in grid[k]:
                    p = {**best, k: val}
                    w = run(p)
                    if w < best_w - 1e-12:
                        best_w, best, improved = w, p, True
            if not improved:
                break
    return {"best": best, "wer": best_w, "table": table, "greedy_wer": greedy, "beam_no_lm_wer": no_lm}


# -------------------------------------------------------------------------- Selbsttest ----
def selftest(verbose: bool = True, n_utts: int = 40, beam: int = 24, rounds: int = 2) -> dict:
    """Synthetische Posteriors + Mini-LM mit akustisch verwechselbaren Wortpaaren (gut/hut, sand/rand): das LM muss die WER
    gegenüber dem Beam ohne LM deutlich senken."""
    import tempfile

    from stimme.stt.lm import NGramLM
    from stimme.text.bpe import CharTokenizer

    rng = random.Random(0)
    templ = [("der", "mann", "ist", "gut"), ("der", "mann", "hat", "einen", "hut"), ("das", "kind", "spielt", "mit", "dem", "sand"),
             ("das", "kind", "ist", "gut"), ("der", "hund", "hat", "einen", "hut"), ("der", "hund", "ist", "alt")]
    sents = [" ".join(rng.choice(templ)) for _ in range(600)]
    tok = CharTokenizer()
    with tempfile.TemporaryDirectory() as d:
        f = Path(d) / "c.txt"
        f.write_text("\n".join(sents) + "\n", encoding="utf-8")
        lm = NGramLM.train([str(f)], vocab_size=100, order=3, dtype=np.float32)
    refs = [" ".join(rng.choice(templ)) for _ in range(n_utts)]
    logps = [synth_logp(tok.encode(r), tok.n_vocab, rng, boost=4.0, noise=0.7, p_swap=0.2, margin=0.8) for r in refs]
    return tune(logps, refs, tok, lm, grid={"lm_weight": [0.0, 0.4, 0.8, 1.2], "word_bonus": [0.0, 1.0, 2.0], "beam_size": [beam], "oov_penalty": [-5.0],
                                 "oov_char_penalty": [-0.5]}, rounds=rounds, verbose=verbose)


# ------------------------------------------------------------------------------ Benchmark ----
def bench(refs_file, bpe_path, lm_path, n: int = 24, boost: float = 7.0, beams: Sequence[int] = (8, 24), params: dict | None = None,
          seed: int = 1, frame_s: float = 0.08) -> list[dict]:
    """Echtzeitfaktor (CPU-Zeit) und WER auf *synthetischen* Posteriors aus Referenzsätzen (nur Geschwindigkeitsmessung/Plausibilität;
    echte Werte erst mit dem trainierten Modell)."""
    from stimme.stt.lm import NGramLM
    from stimme.text.bpe import BPETokenizer

    tok = BPETokenizer.load(bpe_path)
    lm = NGramLM.load(lm_path)
    lines = [l.strip() for l in open(refs_file, encoding="utf-8") if l.strip()]
    rng = random.Random(seed)
    refs = [lines[i] for i in rng.sample(range(len(lines)), min(n, len(lines)))]
    logps = [synth_logp(tok.encode(r), tok.n_vocab, rng, boost=boost, noise=1.0, p_swap=0.15) for r in refs]
    audio_s = sum(len(lp) for lp in logps) * frame_s
    rows = [{"name": "greedy", "wer": wer(refs, [greedy_decode(lp, tok).text for lp in logps])}]
    base = {"lm_weight": 0.5, "word_bonus": 1.0, "token_prune": -10.0, "top_k": 20}
    base.update(params or {})
    for name, use_lm in (("Beam ohne LM", False), ("Beam + LM", True)):
        for beam in beams:
            dec = CTCBeamSearch(tok, lm if use_lm else None, beam_size=beam, **({k: v for k, v in base.items() if use_lm or k not in ("lm_weight",)}))
            t0 = time.process_time()
            hyps = [dec.decode(lp).text for lp in logps]
            cpu = time.process_time() - t0
            rows.append({"name": f"{name}, beam {beam}", "wer": wer(refs, hyps), "cpu_s": cpu, "audio_s": audio_s, "x_realtime": audio_s / cpu})
    for r in rows:
        extra = f"  {r['x_realtime']:6.1f}x Echtzeit (CPU {r['cpu_s']:.2f} s für {r['audio_s']:.0f} s Audio)" if "cpu_s" in r else ""
        print(f"{r['name']:24s} WER {r['wer'] * 100:6.2f} %{extra}", flush=True)
    return rows


# --------------------------------------------------------------------------------- CLI ----
def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--logp", help="npz mit refs + logp_*")
    ap.add_argument("--bpe", help="Tokenizer-JSON (bpe.json)")
    ap.add_argument("--lm", help="LM (lm.bin); ohne: nur Beam ohne LM")
    ap.add_argument("--n", type=int, default=0, help="nur die ersten N Äusserungen")
    ap.add_argument("--search", choices=["coord", "grid"], default="coord")
    ap.add_argument("--lm-weights", type=float, nargs="+")
    ap.add_argument("--word-bonuses", type=float, nargs="+")
    ap.add_argument("--beams", type=int, nargs="+")
    ap.add_argument("--oov-penalties", type=float, nargs="+")
    ap.add_argument("--oov-char-penalties", type=float, nargs="+")
    ap.add_argument("--token-prune", type=float, default=-10.0)
    ap.add_argument("--top-k", type=int, default=20)
    ap.add_argument("--out", help="schreibt das beste Parameter-Set als JSON (z. B. decode.json)")
    ap.add_argument("--selftest", action="store_true")
    ap.add_argument("--bench", metavar="REFS.txt", help="Geschwindigkeits-/Plausibilitätsmessung mit synthetischen Posteriors aus diesen Sätzen")
    a = ap.parse_args(argv)

    if a.selftest:
        res = selftest()
        print(json.dumps({"best": res["best"], "wer": res["wer"], "greedy_wer": res["greedy_wer"], "beam_no_lm_wer": res["beam_no_lm_wer"]}, indent=1))
        return
    if a.bench:
        if not (a.bpe and a.lm):
            ap.error("--bench braucht --bpe und --lm")
        bench(a.bench, a.bpe, a.lm, n=a.n or 24)
        return
    if not (a.logp and a.bpe):
        ap.error("--logp und --bpe sind nötig (oder --selftest/--bench)")
    from stimme.stt.lm import NGramLM
    from stimme.text.bpe import BPETokenizer

    logps, refs = load_logposteriors(a.logp)
    if a.n:
        logps, refs = logps[: a.n], refs[: a.n]
    tok = BPETokenizer.load(a.bpe)
    lm = NGramLM.load(a.lm) if a.lm else None
    grid: dict = {}
    for key, val in (("lm_weight", a.lm_weights), ("word_bonus", a.word_bonuses), ("beam_size", a.beams), ("oov_penalty", a.oov_penalties),
                     ("oov_char_penalty", a.oov_char_penalties)):
        if val:
            grid[key] = val
    print(f"{len(logps)} Äusserungen, V={logps[0].shape[1]}, LM={'ja' if lm else 'nein'}", flush=True)
    res = tune(logps, refs, tok, lm, grid=grid, search=a.search, base={"token_prune": a.token_prune, "top_k": a.top_k})
    print(f"\ngreedy {res['greedy_wer'] * 100:.2f} %  |  Beam ohne LM {res['beam_no_lm_wer'] * 100:.2f} %  |  bester Beam+LM {res['wer'] * 100:.2f} %")
    print("bestes Parameter-Set:", json.dumps(res["best"]))
    if a.out:
        Path(a.out).write_text(json.dumps(res["best"], indent=1) + "\n", encoding="utf-8")
        print("geschrieben:", a.out)


if __name__ == "__main__":
    sys.exit(main())
