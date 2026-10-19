#!/usr/bin/env python
"""Baut das Kneser-Ney-n-Gramm-LM aus dem Korpus (scripts/build_lm_corpus.py) nach $STIMME_DATA/text/lm.bin.

Schritte: Zählen/Schätzen (ungekürzt) -> Pruning-Schwelle so wählen, dass die Datei <= --max-mb bleibt
-> speichern -> Held-out-Perplexität (Wikipedia + MLS-Kapitel) gegen Unigramm-/Bigramm-Baselines
-> Protokoll (Parameter, Zeiten, RAM, Grössen, Perplexitäten) nach lm.bin.json.

Aufruf (nice, lange Läufe über scripts/run_bg.sh):
    python scripts/build_lm.py [--vocab-size 250000] [--order 3] [--max-mb 55] [--mls-weight 2] [--baselines]
"""
from __future__ import annotations

import argparse
import json
import resource
import time
from pathlib import Path

import numpy as np

from stimme.config import TEXT_DATA
from stimme.stt.lm import NGramLM


def rss_mb() -> float:
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--text-dir", default=str(TEXT_DATA))
    ap.add_argument("--out", default=None, help="Standard: <text-dir>/lm.bin")
    ap.add_argument("--vocab-size", type=int, default=250_000)
    ap.add_argument("--order", type=int, default=3)
    ap.add_argument("--mls-weight", type=int, default=2, help="Gewicht der MLS-Transkripte (Hörbuch-Domäne)")
    ap.add_argument("--theta", type=float, default=None, help="feste Pruning-Schwelle (nats); sonst Suche nach --max-mb")
    ap.add_argument("--max-mb", type=float, default=55.0, help="Zielgrösse der Datei (Repo-Limit 60 MB)")
    ap.add_argument("--grid", type=float, nargs="*", default=[0.0, 1.0, 2.0, 4.0, 8.0], help="zusätzliche Schwellen für die Perplexitätstabelle")
    ap.add_argument("--baselines", action="store_true", help="Unigramm-/Bigramm-Baselines mit demselben Korpus trainieren")
    ap.add_argument("--no-eval", action="store_true")
    a = ap.parse_args()

    d = Path(a.text_dir)
    out = Path(a.out) if a.out else d / "lm.bin"
    files = [(d / "lm_wiki.txt", 1), (d / "lm_mls.txt", a.mls_weight)]
    vocab_file = d / "lm_vocab.txt"
    held = {"wiki": d / "lm_heldout_wiki.txt", "mls": d / "lm_heldout_mls.txt"}
    log: dict = {"args": vars(a), "files": [[str(f), w] for f, w in files]}
    t0 = time.time()

    full = NGramLM.train_full(files, vocab_size=a.vocab_size, order=a.order, vocab=vocab_file, verbose=True)
    log["train_seconds"] = round(time.time() - t0, 1)
    log["train_rss_mb"] = round(rss_mb())
    log["full_entries"] = full.info["entries_full"]
    log["discounts"] = {str(k): list(v) for k, v in full.discounts.items()}
    log["n_tokens"], log["n_sentences"] = full.info["n_tokens"], full.info["n_sentences"]
    log["unk_token_share"] = full.info["n_unk_tokens"] / max(full.info["n_tokens"], 1)
    print(f"[build] Training {log['train_seconds']} s, Peak-RSS {log['train_rss_mb']} MB, ungekürzt {log['full_entries']}", flush=True)

    def eval_lm(lm: NGramLM) -> dict:
        return {k: {kk: (round(v, 3) if isinstance(v, float) else v) for kk, v in lm.perplexity(p).items()} for k, p in held.items()}

    # Pruning-Schwelle: kleinste Schwelle, deren gespeicherte Datei <= max-mb ist (Bisektion in log-Raum)
    tmp = out.with_name(out.name + ".probe")
    if a.theta is not None:
        theta = a.theta
    else:
        lo, hi = 0.25, 64.0
        for _ in range(7):
            mid = float(np.sqrt(lo * hi))
            size = full.prune(mid).save(tmp)
            print(f"[build] Probe theta={mid:.3f}: {size / 1e6:.1f} MB, Einträge {full.n_entries(mid)}", flush=True)
            if size / 1e6 <= a.max_mb:
                hi = mid
            else:
                lo = mid
        theta = hi
        tmp.unlink(missing_ok=True)
    t1 = time.time()
    lm = full.prune(theta, params={"theta": theta, "mls_weight": a.mls_weight, "vocab_size": a.vocab_size})
    size = lm.save(out)
    log.update(theta=theta, prune_seconds=round(time.time() - t1, 1), file_bytes=size, entries=lm.n_entries(), vocab=lm.vocab_size)
    print(f"[build] theta={theta:.3f} -> {out} {size / 1e6:.2f} MB, Einträge {lm.n_entries()}", flush=True)

    if not a.no_eval:
        lm = NGramLM.load(out)  # float16-Ablage wie im Betrieb
        log["ppl_final"] = eval_lm(lm)
        log["normalization"] = {"|".join(h) or "<leer>": round(lm.normalization(h), 5)
                                for h in [(), ("<s>",), ("der",), ("in", "der"), ("<s>", "ich"), ("und", "dann")]}
        print("[build] Perplexität final:", json.dumps(log["ppl_final"]), flush=True)
        print("[build] Normalisierung:", json.dumps(log["normalization"]), flush=True)
        grid = {}
        for th in a.grid:
            m = full.prune(th if th > 0 else None)
            e = eval_lm(m)
            grid[str(th)] = {"entries": m.n_entries(), "ppl": e}
            print(f"[build] theta={th}: Einträge {m.n_entries()}, ppl {json.dumps(e)}", flush=True)
            del m
        log["ppl_grid"] = grid
    del full

    if a.baselines:
        base = {}
        for order in range(1, a.order):
            f = NGramLM.train_full(files, vocab_size=a.vocab_size, order=order, vocab=vocab_file)
            m = f.prune(None)
            base[f"order{order}"] = eval_lm(m)
            print(f"[build] Baseline Ordnung {order} (KN, ungekürzt): {json.dumps(base[f'order{order}'])}", flush=True)
            del f, m
        log["ppl_baselines"] = base

    log["total_seconds"] = round(time.time() - t0, 1)
    log["peak_rss_mb"] = round(rss_mb())
    Path(str(out) + ".json").write_text(json.dumps(log, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"[build] fertig in {log['total_seconds']} s, Peak-RSS {log['peak_rss_mb']} MB", flush=True)


if __name__ == "__main__":
    main()
