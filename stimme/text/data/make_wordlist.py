"""Erzeugt ``wordlist_de.tsv`` (Wortformen + Häufigkeit) aus den lokalen Trainingstexten.

Aufruf (aus dem Repo-Wurzelverzeichnis)::

    /home/user/.venv-stimme/bin/python stimme/text/data/make_wordlist.py [--min-count 3]

Gelesen wird **nur** die Textspalte der Thorsten-Parquet-Dateien und die Transkriptspalte der MLS-Dateien
(``$STIMME_DATA/raw``). Die Liste dient ausschließlich der Komposita-Zerlegung und der Präfix-Prüfung im G2P
(„ist das Reststück ein bekanntes Wort?“) – sie enthält keine Aussprachen und keine gelernten Gewichte.
"""
from __future__ import annotations

import argparse
import collections
import glob
import re
from pathlib import Path

import pyarrow.parquet as pq

from stimme.config import RAW

_WORD = re.compile(r"[a-zäöüß]+")


def _iter_texts():
    for f in sorted(glob.glob(str(RAW / "thorsten" / "*.parquet"))):
        yield from pq.read_table(f, columns=["text"]).column("text").to_pylist()
    for f in sorted(glob.glob(str(RAW / "mls_de" / "*.parquet"))):
        pf = pq.ParquetFile(f)
        for b in pf.iter_batches(columns=["transcript"], batch_size=2000):
            yield from b.column("transcript").to_pylist()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--min-count", type=int, default=3)
    ap.add_argument("--out", default=str(Path(__file__).with_name("wordlist_de.tsv")))
    args = ap.parse_args()
    cnt: collections.Counter[str] = collections.Counter()
    for t in _iter_texts():
        cnt.update(_WORD.findall(t.lower()))
    items = [(w, c) for w, c in cnt.items() if c >= args.min_count and len(w) >= 2]
    items.sort(key=lambda x: (-x[1], x[0]))
    with open(args.out, "w", encoding="utf-8") as f:
        f.write("# Wortformen mit Häufigkeit (Thorsten-Text + MLS-Transkripte); erzeugt von make_wordlist.py\n")
        for w, c in items:
            f.write(f"{w}\t{c}\n")
    print(f"{len(items)} Wörter -> {args.out}")


if __name__ == "__main__":
    main()
