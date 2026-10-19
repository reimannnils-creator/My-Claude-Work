"""Eigener BPE-Tokenizer (ohne Bibliothek) und ein Zeichen-Tokenizer mit gleicher Schnittstelle.

Konventionen (CTC, ARCHITEKTUR.md):
* ID 0 = Blank (``<blank>``), danach das Basisvokabular ``▁ a-z ä ö ü ß`` und die gelernten Merges in Lernreihenfolge.
* Jedes Wort bekommt den Wortanfangsmarker ``▁`` (U+2581) vorangestellt; Leerzeichen sind nur im Marker kodiert.
* Eingabe muss mit ``normalize_transcript`` normalisiert sein (klein, nur a-zäöüß, einfache Leerzeichen).
  Unbekannte Zeichen werden beim Kodieren übersprungen (``strict=True``: ``ValueError``).
  ``decode(encode(t)) == " ".join(t.split())`` für normalisierten Text.

Lernen: Wortfrequenz-Wörterbuch, inkrementelle Paarzähler mit Heap (lazy) -> deutlich unter einer Minute für Millionen Wörter.
Kodieren: gieriges Anwenden der Merges nach Lernreihenfolge (Rang), Cache pro Wort.

Kommandozeile (Trainieren + Statistik)::

    python -m stimme.text.bpe train --sizes 256 512 1024 --default 512
"""
from __future__ import annotations

import heapq
import json
import os
from collections import Counter
from pathlib import Path
from typing import Iterable

WORD_MARK = "▁"  # ▁
BLANK = "<blank>"
BLANK_ID = 0
CHARS = "abcdefghijklmnopqrstuvwxyzäöüß"
FORMAT_VERSION = 1


class BPETokenizer:
    """BPE-Tokenizer mit Blank=0. ``BPETokenizer.train(texts, vocab_size)`` lernt, ``load``/``save`` (JSON) persistieren."""

    kind = "bpe"

    def __init__(self, merges: list[tuple[str, str]] | None = None):
        self.merges: list[tuple[str, str]] = [(a, b) for a, b in (merges or [])]
        self.id_to_token: list[str] = [BLANK, WORD_MARK, *CHARS] + [a + b for a, b in self.merges]
        self.token_to_id: dict[str, int] = {t: i for i, t in enumerate(self.id_to_token)}
        if len(self.token_to_id) != len(self.id_to_token):
            raise ValueError("Doppelte Tokens im Vokabular (inkonsistente Merges)")
        self._char_ids = {c: self.token_to_id[c] for c in CHARS}
        self._mark_id = self.token_to_id[WORD_MARK]
        n_base = 2 + len(CHARS)
        # (id_links, id_rechts) -> (Rang, neue_id)
        self._ranks: dict[tuple[int, int], tuple[int, int]] = {
            (self.token_to_id[a], self.token_to_id[b]): (r, n_base + r) for r, (a, b) in enumerate(self.merges)
        }
        self._cache: dict[str, tuple[int, ...]] = {}

    # ------------------------------------------------------------ Eigenschaften ----
    @property
    def n_vocab(self) -> int:
        return len(self.id_to_token)

    vocab_size = n_vocab
    blank_id = BLANK_ID

    @property
    def word_start(self) -> list[bool]:
        """Pro ID: beginnt das Token ein neues Wort (Marker vorn)? Für Wort-Dekodierung/Beam-Search."""
        return [t.startswith(WORD_MARK) for t in self.id_to_token]

    def __len__(self) -> int:
        return self.n_vocab

    # --------------------------------------------------------------- Kodieren ----
    def _encode_word(self, word: str, strict: bool) -> tuple[int, ...]:
        hit = self._cache.get(word)
        if hit is not None:
            return hit
        ids = [self._mark_id]
        unknown = False
        for ch in word:
            cid = self._char_ids.get(ch)
            if cid is None:
                if strict:
                    raise ValueError(f"Unbekanntes Zeichen {ch!r} in {word!r} (Text normalisieren!)")
                unknown = True
                continue
            ids.append(cid)
        if len(ids) == 1:  # Wort bestand nur aus unbekannten Zeichen
            ids = []
        ranks = self._ranks
        while len(ids) > 1:
            best_rank, best_new, best_pair = None, 0, None
            for i in range(len(ids) - 1):
                hit2 = ranks.get((ids[i], ids[i + 1]))
                if hit2 is not None and (best_rank is None or hit2[0] < best_rank):
                    best_rank, best_new, best_pair = hit2[0], hit2[1], (ids[i], ids[i + 1])
            if best_pair is None:
                break
            out, i = [], 0
            while i < len(ids):
                if i + 1 < len(ids) and (ids[i], ids[i + 1]) == best_pair:
                    out.append(best_new)
                    i += 2
                else:
                    out.append(ids[i])
                    i += 1
            ids = out
        res = tuple(ids)
        if not unknown and len(self._cache) < 2_000_000:  # Wörter mit unbekannten Zeichen nie cachen (strict-Prüfung!)
            self._cache[word] = res
        return res

    def encode(self, text: str, strict: bool = False) -> list[int]:
        """Text -> Token-IDs (ohne Blank). Mehrfache Leerzeichen werden zusammengefasst."""
        out: list[int] = []
        for w in text.split():
            out.extend(self._encode_word(w, strict))
        return out

    def decode(self, ids: Iterable[int]) -> str:
        """Token-IDs -> Text. Blank (0) wird übersprungen; ungültige IDs lösen ``ValueError`` aus."""
        n = len(self.id_to_token)
        parts = []
        for i in ids:
            i = int(i)
            if i == BLANK_ID:
                continue
            if not 0 < i < n:
                raise ValueError(f"Ungültige Token-ID {i} (n_vocab={n})")
            parts.append(self.id_to_token[i])
        return "".join(parts).replace(WORD_MARK, " ").strip()

    # ------------------------------------------------------------------ Lernen ----
    @classmethod
    def train(cls, texts: Iterable[str], vocab_size: int) -> "BPETokenizer":
        """Lernt BPE-Merges aus Texten bis ``vocab_size`` (inkl. Blank und Basisvokabular)."""
        base = cls()
        n_base = base.n_vocab
        if vocab_size < n_base:
            raise ValueError(f"vocab_size {vocab_size} < Basisvokabular {n_base}")
        counts: Counter[str] = Counter()
        for t in texts:
            counts.update(t.split())
        merged_counts: dict[tuple[int, ...], int] = {}
        for w, c in counts.items():
            ids = tuple(base._char_ids[ch] for ch in w if ch in base._char_ids)
            if ids:
                merged_counts[ids] = merged_counts.get(ids, 0) + c
        mark = base._mark_id
        seqs: list[list[int]] = [[mark, *ids] for ids in merged_counts]
        freq: list[int] = list(merged_counts.values())

        pair_count: dict[tuple[int, int], int] = {}
        where: dict[tuple[int, int], set[int]] = {}
        for wi, s in enumerate(seqs):
            f = freq[wi]
            for p in zip(s, s[1:]):
                pair_count[p] = pair_count.get(p, 0) + f
                where.setdefault(p, set()).add(wi)
        heap = [(-c, p[0], p[1]) for p, c in pair_count.items()]
        heapq.heapify(heap)

        tokens = list(base.id_to_token)
        merges: list[tuple[str, str]] = []
        while len(tokens) < vocab_size and heap:
            negc, a, b = heapq.heappop(heap)
            cur = pair_count.get((a, b), 0)
            if cur <= 0:
                continue
            if cur != -negc:  # veralteter Eintrag (Zähler ist gesunken): aktualisiert zurücklegen
                heapq.heappush(heap, (-cur, a, b))
                continue
            new_id = len(tokens)
            tokens.append(tokens[a] + tokens[b])
            merges.append((tokens[a], tokens[b]))
            touched: set[tuple[int, int]] = set()
            for wi in where.pop((a, b), ()):
                s = seqs[wi]
                out, i, changed = [], 0, False
                while i < len(s):
                    if i + 1 < len(s) and s[i] == a and s[i + 1] == b:
                        out.append(new_id)
                        i += 2
                        changed = True
                    else:
                        out.append(s[i])
                        i += 1
                if not changed:
                    continue
                f = freq[wi]
                for p in zip(s, s[1:]):
                    pair_count[p] -= f
                for p in zip(out, out[1:]):
                    pair_count[p] = pair_count.get(p, 0) + f
                    where.setdefault(p, set()).add(wi)
                    touched.add(p)
                seqs[wi] = out
            pair_count.pop((a, b), None)
            for p in touched:
                c = pair_count.get(p, 0)
                if c > 0:
                    heapq.heappush(heap, (-c, p[0], p[1]))
        return cls(merges)

    # ---------------------------------------------------------- Persistenz ----
    def to_dict(self) -> dict:
        return {
            "type": self.kind,
            "version": FORMAT_VERSION,
            "word_marker": WORD_MARK,
            "blank_id": BLANK_ID,
            "n_vocab": self.n_vocab,
            "vocab": self.id_to_token,
            "merges": [list(m) for m in self.merges],
        }

    def save(self, path: str | os.PathLike) -> None:
        """Schreibt JSON (feste Schlüssel- und Listenreihenfolge, atomar)."""
        p = Path(path)
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_name(p.name + ".tmp")
        tmp.write_text(json.dumps(self.to_dict(), ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        os.replace(tmp, p)

    @classmethod
    def from_dict(cls, d: dict) -> "BPETokenizer":
        if d.get("version") != FORMAT_VERSION:
            raise ValueError(f"Nicht unterstützte Tokenizer-Version {d.get('version')!r}")
        if d.get("word_marker") != WORD_MARK:
            raise ValueError("Unerwarteter Wortmarker in der Tokenizer-Datei")
        tok = cls([(a, b) for a, b in d["merges"]])
        if d.get("vocab") is not None and list(d["vocab"]) != tok.id_to_token:
            raise ValueError("Vokabular der Datei passt nicht zu den Merges")
        return tok

    @classmethod
    def load(cls, path: str | os.PathLike) -> "BPETokenizer":
        d = json.loads(Path(path).read_text(encoding="utf-8"))
        if d.get("type") == "char" and cls is BPETokenizer:
            return CharTokenizer.from_dict(d)
        return cls.from_dict(d)


class CharTokenizer(BPETokenizer):
    """Zeichen-Tokenizer (BPE ohne Merges): ``<blank>, ▁, a-z, ä, ö, ü, ß`` (32 IDs). Gleiche Schnittstelle."""

    kind = "char"

    def __init__(self, merges=None):
        if merges:
            raise ValueError("CharTokenizer hat keine Merges")
        super().__init__([])

    @classmethod
    def train(cls, texts: Iterable[str] = (), vocab_size: int = 0) -> "CharTokenizer":  # noqa: ARG003
        return cls()


def load_tokenizer(path: str | os.PathLike) -> BPETokenizer:
    """Lädt je nach ``type`` in der Datei einen BPE- oder Zeichen-Tokenizer."""
    return BPETokenizer.load(path)


# ------------------------------------------------------------- Statistik ----


def token_stats(tok: BPETokenizer, rows: list[dict], subsampling: int = 8, ratio_thr: float = 0.6) -> dict:
    """Token-Statistik über Äußerungen ``{text, n_frames}`` (10-ms-Frames); Encoder-Frames = ceil(n_frames / subsampling)."""
    import numpy as np

    n_tok, secs, words, ratio, needed_ratio = [], [], [], [], []
    for r in rows:
        ids = tok.encode(r["text"])
        t_enc = max(-(-r["n_frames"] // subsampling), 1)  # wie 3x Conv-Stride-2: ceil(n/8)
        repeats = sum(1 for x, y in zip(ids, ids[1:]) if x == y)  # CTC braucht zwischen Wiederholungen ein Blank
        n_tok.append(len(ids))
        secs.append((r["n_frames"] - 1) / 100.0)
        words.append(len(r["text"].split()))
        ratio.append(len(ids) / t_enc)
        needed_ratio.append((len(ids) + repeats) / t_enc)
    n_tok_a, secs_a, ratio_a, need_a = map(np.asarray, (n_tok, secs, ratio, needed_ratio))
    tps = n_tok_a / secs_a
    return {
        "n_vocab": tok.n_vocab,
        "utterances": len(rows),
        "tokens_per_second_mean": round(float(tps.mean()), 3),
        "tokens_per_second_p50": round(float(np.percentile(tps, 50)), 3),
        "tokens_per_second_p95": round(float(np.percentile(tps, 95)), 3),
        "tokens_per_second_max": round(float(tps.max()), 3),
        "tokens_per_word": round(float(n_tok_a.sum() / max(sum(words), 1)), 3),
        "tokens_total": int(n_tok_a.sum()),
        "encoder_frames_per_second": round(100.0 / subsampling, 3),
        "token_frame_ratio_mean": round(float(ratio_a.mean()), 4),
        "token_frame_ratio_p95": round(float(np.percentile(ratio_a, 95)), 4),
        f"share_ratio_gt_{ratio_thr}": round(float((ratio_a > ratio_thr).mean()), 4),
        "share_ctc_infeasible": round(float((need_a > 1.0).mean()), 5),
        "share_ctc_need_gt_0.8": round(float((need_a > 0.8).mean()), 4),
    }


# ----------------------------------------------------------- Kommandozeile ----


def _cli_train(args) -> None:
    import shutil
    import time

    from stimme.config import STT_DATA

    out = Path(args.out) if args.out else STT_DATA
    src = Path(args.jsonl) if args.jsonl else STT_DATA / "train.jsonl"
    rows = [json.loads(line) for line in open(src, encoding="utf-8")]
    texts = [r["text"] for r in rows]
    n_words = sum(len(t.split()) for t in texts)
    print(f"{src}: {len(rows)} Äußerungen, {n_words} Wörter")
    stats: dict[str, dict] = {}
    for size in args.sizes:
        t0 = time.time()
        tok = BPETokenizer.train(texts, size)
        dt = time.time() - t0
        p = out / f"bpe_{size}.json"
        tok.save(p)
        st = token_stats(tok, rows)
        st["train_seconds"] = round(dt, 2)
        stats[str(size)] = st
        print(f"bpe_{size}: n_vocab={tok.n_vocab}, Lernzeit {dt:.1f}s, {st}")
    if args.default in args.sizes:
        shutil.copyfile(out / f"bpe_{args.default}.json", out / "bpe.json")
        print(f"bpe.json = bpe_{args.default}.json")
    ch = token_stats(CharTokenizer(), rows)
    stats["char"] = ch
    print(f"char: {ch}")
    (out / "bpe_stats.json").write_text(json.dumps(stats, indent=1, ensure_ascii=False), encoding="utf-8")


def main(argv: list[str] | None = None) -> None:
    import argparse

    ap = argparse.ArgumentParser(description="BPE-Tokenizer lernen und Token-Statistiken berechnen")
    sub = ap.add_subparsers(dest="cmd", required=True)
    t = sub.add_parser("train", help="BPE auf STT-Trainings-Transkripten lernen")
    t.add_argument("--jsonl", help="Standard: $STIMME_DATA/stt/train.jsonl")
    t.add_argument("--out", help="Ausgabeordner (Standard: $STIMME_DATA/stt)")
    t.add_argument("--sizes", type=int, nargs="+", default=[256, 512, 1024])
    t.add_argument("--default", type=int, default=512, help="Größe, die als bpe.json kopiert wird")
    t.set_defaults(fn=_cli_train)
    a = ap.parse_args(argv)
    a.fn(a)


if __name__ == "__main__":
    main()
