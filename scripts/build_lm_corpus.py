#!/usr/bin/env python
"""Baut das Sprachmodell-Korpus aus Wikipedia-DE und den MLS-TRAIN-Transkripten.

Ausgaben in $STIMME_DATA/text/:
  lm_wiki.txt           Wikipedia-Sätze (normalisiert, ein Satz pro Zeile, dedupliziert)
  lm_mls.txt            MLS-Train-Transkripte (normalisiert), ohne zurückgehaltene Kapitel
  lm_corpus.txt         lm_wiki.txt + lm_mls.txt (mls_repeat-fach: Hörbuch-Domäne hoch gewichtet)
  lm_heldout_wiki.txt   zurückgehaltene Wikipedia-Sätze (ganze Artikel, per ID-Hash)
  lm_heldout_mls.txt    zurückgehaltene MLS-Train-Transkripte (ganze Kapitel, per Kapitel-ID-Hash)
  lm_vocab.txt          "Wort<TAB>gewichteter Zähler" absteigend (Zähler wie in lm_corpus.txt)
  lm_corpus_stats.json  Statistik (Wörter, Sätze, Verwerfungsgründe)

Leckage-Schutz: ausschliesslich MLS-Train-Shards (train-*.parquet); dev/test werden nie geöffnet.
Gelesen werden nur die Spalten transcript und chapter_id (kein Audio).
Speicher: zeilenweises Streaming je Parquet-Rowgroup, ein Prozess.

Aufruf (nice, lange Läufe über scripts/run_bg.sh):
    python scripts/build_lm_corpus.py [--wiki-words 26000000] [--mls-repeat 2]
"""
from __future__ import annotations

import argparse
import json
import random
import re
import sys
import time
import zlib
from collections import Counter
from pathlib import Path

import pyarrow.parquet as pq

from stimme.config import RAW, TEXT_DATA
from stimme.text.stt_norm import normalize_transcript

# ----------------------------------------------------------------- Satzsegmentierung ----
_ABBR = {
    "bzw", "ca", "dr", "prof", "nr", "st", "usw", "etc", "vgl", "abb", "hrsg", "geb", "gest", "ggf", "inkl", "evtl",
    "mio", "mrd", "std", "str", "jh", "chr", "sog", "bd", "bde", "hl", "hg", "jr", "sen", "kath", "ev", "dt", "engl",
    "frz", "ital", "lat", "gr", "jhd", "bzgl", "ders", "dies", "ebd", "fa", "frl", "hr", "tel", "zb", "dh", "ua", "uvm",
    "ff", "sc", "co", "mr", "mrs", "ing", "mag", "dipl", "univ", "pl", "anm", "art", "abs", "ed", "mus", "op", "kg",
}
_END = re.compile(r"([.!?]+)([\"“”»«'’\)\]]*)(\s+)")
_PAREN = re.compile(r"\([^()]*\)")
_OPEN_OK = set("„\"»«'“(")
_BAD_CHARS = re.compile(
    r"[^\sA-Za-zÄÖÜäöüß0-9.,;:!?\-–—\"'„“”»«‚‘’…"
    r"ÀÁÂÃÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÙÚÛÝàáâãåçèéêëìíîïñòóôõùúûýÿ]"
)
_HARD_BAD = re.compile(r"[%&§€$°+=/\\|\[\]{}<>@#~^*_†‡±×·]|https?:|www\.")
_TEMPLATE_HOLE = re.compile(r"  |\(\s|\s\)|\(\)|\s,|\s\.(?!\.)|\s;|\s:")
_DIGIT = re.compile(r"\d")


def split_sentences(par: str) -> list[str]:
    """Teilt einen Absatz an .!? + Grossbuchstabe; Abkürzungen, Initialen und Ordinalzahlen trennen nicht."""
    out: list[str] = []
    start = 0
    for m in _END.finditer(par):
        nxt = par[m.end(3): m.end(3) + 1]
        if not nxt or not (nxt.isupper() or nxt in _OPEN_OK):
            continue
        if m.group(1) == ".":
            j = m.start(1)
            tok = par[par.rfind(" ", start, j) + 1: j]
            tl = tok.lower().strip("\"„“»«'(")
            if len(tl) <= 1 or "." in tl or tl in _ABBR or tl.isdigit():
                continue
        out.append(par[start: m.end(2)].strip())
        start = m.end(3)
    rest = par[start:].strip()
    if rest:
        out.append(rest)
    return out


def numbers_supported() -> bool:
    """Prüft, ob normalize_transcript Ziffern ausschreibt (sonst: Sätze mit Ziffern verwerfen)."""
    probe = normalize_transcript("Im Jahr 1998 gab es 3 Autos")
    return any(k in probe for k in ("tausend", "hundert", "neunzehn", "drei"))


class Cleaner:
    def __init__(self, min_words: int, max_words: int):
        self.min_words, self.max_words = min_words, max_words
        self.digits_ok = numbers_supported()
        self.drop: Counter[str] = Counter()

    def clean(self, sent: str) -> str | None:
        """Wikipedia-Satz -> normalisierter Satz oder None."""
        if len(sent) < 12:
            self.drop["kurz"] += 1
            return None
        if _TEMPLATE_HOLE.search(sent):
            self.drop["vorlagenrest"] += 1
            return None
        s = sent.replace("\xa0", " ")
        for _ in range(2):
            s = _PAREN.sub(" ", s)
        if "(" in s or ")" in s:
            self.drop["klammer"] += 1
            return None
        if _HARD_BAD.search(s):
            self.drop["sonderzeichen"] += 1
            return None
        if _BAD_CHARS.search(s):
            self.drop["unzulaessige_zeichen"] += 1
            return None
        if not self.digits_ok and _DIGIT.search(s):
            self.drop["ziffern"] += 1
            return None
        return self.finish(s)

    def finish(self, s: str) -> str | None:
        norm = normalize_transcript(s)
        words = norm.split()
        if not (self.min_words <= len(words) <= self.max_words):
            self.drop["wortzahl"] += 1
            return None
        if max(map(len, words)) > 35:
            self.drop["langes_wort"] += 1
            return None
        return norm


def wiki_sentences(text: str) -> list[str]:
    out: list[str] = []
    for line in text.split("\n"):
        line = line.strip()
        if len(line) < 30 or line[0] in "*-•#|=:;!":
            continue
        if line[-1] not in ".!?\"“»'’)" or not (line[0].isupper() or line[0] in _OPEN_OK):
            continue  # Überschriften, Listenreste, abgeschnittene Absätze
        for s in split_sentences(line):
            if s and s[-1] in ".!?\"“»'’)" and (s[0].isupper() or s[0] in _OPEN_OK):
                out.append(s)
    return out


# -------------------------------------------------------------------------- Hauptlauf ----
def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", default=str(TEXT_DATA))
    ap.add_argument("--wiki-words", type=int, default=26_000_000, help="Ziel-Wortzahl Wikipedia (Rowgroups zufällig, bis erreicht)")
    ap.add_argument("--mls-repeat", type=int, default=2, help="Gewicht der MLS-Transkripte in lm_corpus.txt (Wiederholungen)")
    ap.add_argument("--min-words", type=int, default=3)
    ap.add_argument("--max-words", type=int, default=40)
    ap.add_argument("--max-sent-per-article", type=int, default=300)
    ap.add_argument("--heldout-wiki-mod", type=int, default=100, help="Artikel mit crc32(id) %% N == 0 -> Held-out")
    ap.add_argument("--heldout-mls-mod", type=int, default=8, help="Kapitel mit crc32(chapter_id) %% N == REM -> Held-out")
    ap.add_argument("--heldout-mls-rem", type=int, default=6, help="(25 Train-Kapitel; 6 von 8 ergibt 4 Kapitel/4 Sprecher, ca. 113k Wörter)")
    ap.add_argument("--heldout-max", type=int, default=30000, help="max. Sätze je Held-out-Datei")
    ap.add_argument("--wiki-shards", nargs="+", default=["wiki-00001.parquet", "wiki-00010.parquet"])
    ap.add_argument("--max-row-groups", type=int, default=0, help="nur zum Testen: Rowgroups begrenzen")
    ap.add_argument("--seed", type=int, default=1234)
    a = ap.parse_args()

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    cleaner = Cleaner(a.min_words, a.max_words)
    print(f"[{time.time() - t0:6.1f}s] Ziffern ausgeschrieben durch normalize_transcript: {cleaner.digits_ok}", flush=True)
    stats: dict = {"digits_supported": cleaner.digits_ok, "args": vars(a)}

    # ---------------- MLS (nur Train-Shards; nur Spalten transcript + chapter_id) ----
    mls_files = sorted((RAW / "mls_de").glob("train-*.parquet"))
    if not mls_files:
        sys.exit("keine MLS-Train-Shards gefunden")
    assert all(p.name.startswith("train-") for p in mls_files)
    cnt_mls: Counter[str] = Counter()
    n_mls = n_mls_held = w_mls = w_mls_held = 0
    with open(out / "lm_mls.txt", "w", encoding="utf-8") as f_m, open(out / "lm_heldout_mls.txt", "w", encoding="utf-8") as f_h:
        for p in mls_files:
            pf = pq.ParquetFile(p)
            for rg in range(pf.metadata.num_row_groups):
                tbl = pf.read_row_group(rg, columns=["transcript", "chapter_id"])
                for tr, ch in zip(tbl.column("transcript").to_pylist(), tbl.column("chapter_id").to_pylist()):
                    norm = normalize_transcript(tr or "")
                    n = len(norm.split())
                    if n < 1:
                        continue
                    if zlib.crc32(str(ch).encode()) % a.heldout_mls_mod == a.heldout_mls_rem:
                        f_h.write(norm + "\n")
                        n_mls_held += 1
                        w_mls_held += n
                    else:
                        f_m.write(norm + "\n")
                        cnt_mls.update(norm.split())
                        n_mls += 1
                        w_mls += n
            print(f"[{time.time() - t0:6.1f}s] {p.name}: MLS bisher {n_mls} Zeilen, {w_mls} Wörter (held-out {n_mls_held})", flush=True)
    stats.update(mls_lines=n_mls, mls_words=w_mls, mls_heldout_lines=n_mls_held, mls_heldout_words=w_mls_held)

    # ---------------- Wikipedia ----
    groups = []
    for name in a.wiki_shards:
        pf = pq.ParquetFile(RAW / "wiki_de" / name)
        groups += [(name, i) for i in range(pf.metadata.num_row_groups)]
    random.Random(a.seed).shuffle(groups)
    if a.max_row_groups:
        groups = groups[: a.max_row_groups]
    cnt_wiki: Counter[str] = Counter()
    seen: set[int] = set()
    n_wiki = n_wiki_held = w_wiki = w_wiki_held = n_raw = n_dup = n_groups = 0
    pfs: dict[str, pq.ParquetFile] = {}
    with open(out / "lm_wiki.txt", "w", encoding="utf-8") as f_w, open(out / "lm_heldout_wiki.txt", "w", encoding="utf-8") as f_h:
        for name, rg in groups:
            if w_wiki >= a.wiki_words:
                break
            pf = pfs.setdefault(name, pq.ParquetFile(RAW / "wiki_de" / name))
            tbl = pf.read_row_group(rg, columns=["id", "text"])
            for aid, text in zip(tbl.column("id").to_pylist(), tbl.column("text").to_pylist()):
                held = zlib.crc32(str(aid).encode()) % a.heldout_wiki_mod == 0
                if held and n_wiki_held >= a.heldout_max:
                    continue
                kept = 0
                for s in wiki_sentences(text or ""):
                    n_raw += 1
                    norm = cleaner.clean(s)
                    if norm is None:
                        continue
                    if held:
                        f_h.write(norm + "\n")
                        n_wiki_held += 1
                        w_wiki_held += len(norm.split())
                        continue
                    h = hash(norm)
                    if h in seen:
                        n_dup += 1
                        continue
                    seen.add(h)
                    f_w.write(norm + "\n")
                    cnt_wiki.update(norm.split())
                    n_wiki += 1
                    w_wiki += len(norm.split())
                    kept += 1
                    if kept >= a.max_sent_per_article:
                        break
            n_groups += 1
            if n_groups % 5 == 0:
                print(f"[{time.time() - t0:6.1f}s] Wiki: {n_groups} Rowgroups, {n_wiki} Sätze, {w_wiki} Wörter, "
                      f"verworfen {dict(cleaner.drop)}", flush=True)
    stats.update(wiki_sentences=n_wiki, wiki_words=w_wiki, wiki_heldout_sentences=n_wiki_held, wiki_heldout_words=w_wiki_held,
                 wiki_candidates=n_raw, wiki_duplicates=n_dup, wiki_row_groups=n_groups, dropped=dict(cleaner.drop))
    del seen

    # ---------------- lm_corpus.txt + Vokabular ----
    with open(out / "lm_corpus.txt", "wb") as f_c:
        with open(out / "lm_wiki.txt", "rb") as f:
            while chunk := f.read(1 << 24):
                f_c.write(chunk)
        for _ in range(a.mls_repeat):
            with open(out / "lm_mls.txt", "rb") as f:
                while chunk := f.read(1 << 24):
                    f_c.write(chunk)
    total: Counter[str] = Counter(cnt_wiki)
    for w, c in cnt_mls.items():
        total[w] += a.mls_repeat * c
    n_types = len(total)
    with open(out / "lm_vocab.txt", "w", encoding="utf-8") as f_v:
        for w, c in sorted(total.items(), key=lambda kv: (-kv[1], kv[0])):
            if c < 2:
                break
            f_v.write(f"{w}\t{c}\n")
    n_tok = sum(total.values())
    stats.update(corpus_lines=n_wiki + a.mls_repeat * n_mls, corpus_words_weighted=n_tok, types=n_types,
                 mls_share_weighted=round(a.mls_repeat * w_mls / max(n_tok, 1), 4), seconds=round(time.time() - t0, 1))
    (out / "lm_corpus_stats.json").write_text(json.dumps(stats, indent=1, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(stats, indent=1, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
