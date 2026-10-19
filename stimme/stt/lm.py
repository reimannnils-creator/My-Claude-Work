"""Wort-n-Gram-Sprachmodell: interpoliertes modifiziertes Kneser-Ney, kompaktes numpy-Binärformat.

Aufbau (Ordnung <= 3, Wort-IDs 18 Bit -> jedes 3-Gramm exakt in einem uint64):

* Vokabular: ``<unk>``=0, ``<s>``=1, ``</s>``=2, danach die häufigsten Wörter (höchstens 2**18-1 IDs).
* Tabellen je Ordnung: sortierte uint64-Schlüssel ``w1<<36 | w2<<18 | w3`` -> ln-Wahrscheinlichkeit (float16/32)
  und (für Kontexte) ln-Backoff gamma. Gespeichert wird die *interpolierte* Wahrscheinlichkeit (KenLM-Darstellung):
  ``p(w|h) = stored(h,w)`` falls vorhanden, sonst ``bow(h) * p(w|h')``.
* Training rein in numpy: Fenster -> Schlüssel -> Sortieren -> Zählen (blockweise), Kontext-Gruppen per ``reduceat``;
  Fortsetzungszähler (Kneser-Ney) je Quelle gewichtet, Rabatte D1/D2/D3+ aus den Zähler-Zählern.
* Pruning: gewichtete Differenz nach Seymore-Rosenfeld (Gewinn der Trainings-Log-Likelihood je n-Gramm), danach
  Backoff-Gewichte exakt neu normiert (Summe über das Vokabular bleibt 1).

``NGramLM.score(history, word)`` liefert ln p(word | history) (history: Tupel der vorangehenden Wörter, ggf. mit ``<s>``).
"""
from __future__ import annotations

import bisect
import json
import math
import os
import time
from collections import Counter
from pathlib import Path
from typing import Iterable, Sequence

import numpy as np

UNK, BOS, EOS = "<unk>", "<s>", "</s>"
UNK_ID, BOS_ID, EOS_ID = 0, 1, 2
N_SPECIAL = 3
ID_BITS = 18
ID_MASK = (1 << ID_BITS) - 1
MAX_VOCAB = ID_MASK  # IDs 0 .. 2**18-2
FORMAT_VERSION = 1
LOG_ZERO = -99.0  # ln 0 (z. B. <s> als vorhergesagtes Wort)
_U = np.uint64


def _mask(n: int) -> int:
    return (1 << (ID_BITS * n)) - 1


# ------------------------------------------------------------------------------ Vokabular ----
class _VocabIndex:
    """Wortliste -> ID-Arrays (pyarrow-Hash, sonst Python-dict); unbekannte Wörter -> <unk>."""

    def __init__(self, words: Sequence[str]):
        self.words = list(words)
        self._dict = {w: i for i, w in enumerate(self.words)}
        self._pa = None
        try:
            import pyarrow as pa

            self._pa = pa.array(self.words, type=pa.string())
        except Exception:  # pyarrow optional
            self._pa = None

    def encode(self, tokens: list[str]) -> np.ndarray:
        if not tokens:
            return np.empty(0, np.uint32)
        if self._pa is not None:
            import pyarrow as pa
            import pyarrow.compute as pc

            idx = pc.index_in(pa.array(tokens, type=pa.string()), value_set=self._pa)
            return idx.fill_null(UNK_ID).to_numpy(zero_copy_only=False).astype(np.uint32, copy=False)
        get = self._dict.get
        return np.fromiter((get(w, UNK_ID) for w in tokens), dtype=np.uint32, count=len(tokens))


def _iter_blocks(path: str | os.PathLike, block_lines: int) -> Iterable[list[str]]:
    with open(path, encoding="utf-8") as f:
        block: list[str] = []
        for line in f:
            line = line.strip()
            if line:
                block.append(line)
                if len(block) >= block_lines:
                    yield block
                    block = []
        if block:
            yield block


def _lines_to_ids(lines: Sequence[str], vindex: _VocabIndex) -> np.ndarray:
    """Sätze -> ID-Strom ``<s> w .. </s> <s> w .. </s>``."""
    if not lines:
        return np.empty(0, np.uint32)
    tokens = ("<s> " + " </s> <s> ".join(lines) + " </s>").split()
    return vindex.encode(tokens)


def _encode_file(path, vindex: _VocabIndex, block_lines: int = 300_000) -> np.ndarray:
    parts = [_lines_to_ids(b, vindex) for b in _iter_blocks(path, block_lines)]
    return np.concatenate(parts) if parts else np.empty(0, np.uint32)


def count_words(files: Sequence[tuple[str, int]], block_lines: int = 300_000) -> Counter:
    """Gewichtete Wortzähler über Textdateien (Streaming)."""
    total: Counter = Counter()
    for path, w in files:
        c: Counter = Counter()
        for block in _iter_blocks(path, block_lines):
            for line in block:
                c.update(line.split())
        for k, v in c.items():
            total[k] += v * w
    return total


def select_vocab(counts: Counter, vocab_size: int, min_count: int = 1) -> list[str]:
    """Spezial-IDs + die häufigsten Wörter (Gleichstand alphabetisch) -> Wortliste mit ID = Position."""
    if vocab_size > MAX_VOCAB:
        raise ValueError(f"vocab_size {vocab_size} > {MAX_VOCAB} (18-Bit-IDs)")
    for sp in (UNK, BOS, EOS):
        counts.pop(sp, None)
    items = [(w, c) for w, c in counts.items() if c >= min_count]
    items.sort(key=lambda kv: (-kv[1], kv[0]))
    return [UNK, BOS, EOS] + [w for w, _ in items[: max(vocab_size - N_SPECIAL, 0)]]


def load_vocab_file(path: str | os.PathLike, vocab_size: int, min_count: int = 1) -> list[str]:
    """Liest ``Wort<TAB>Zähler`` (absteigend sortiert, wie lm_vocab.txt) und nimmt die ersten Wörter."""
    words: list[str] = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            parts = line.rstrip("\n").split("\t")
            if len(parts) > 1 and int(parts[1]) < min_count:
                break
            if parts[0] and parts[0] not in (UNK, BOS, EOS):
                words.append(parts[0])
            if len(words) >= vocab_size - N_SPECIAL:
                break
    return [UNK, BOS, EOS] + words


# --------------------------------------------------------------------------------- Zählen ----
def _windows(x: np.ndarray, n: int) -> np.ndarray:
    """Gültige n-Gramm-Fenster als gepackte uint64-Schlüssel (kein <s> ausser vorn, kein </s> ausser hinten)."""
    m = len(x) - n + 1
    if m <= 0:
        return np.empty(0, np.uint64)
    valid = np.ones(m, bool)
    key = np.zeros(m, np.uint64)
    for j in range(n):
        xj = x[j: j + m]
        if j > 0:
            valid &= xj != BOS_ID
        if j < n - 1:
            valid &= xj != EOS_ID
        key <<= _U(ID_BITS)
        key |= xj.astype(np.uint64)
    return key[valid]


def _runs(sorted_keys: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Sortierte Schlüssel -> (eindeutige Schlüssel, Häufigkeiten)."""
    n = len(sorted_keys)
    if n == 0:
        return sorted_keys, np.empty(0, np.int64)
    flag = np.empty(n, bool)
    flag[0] = True
    np.not_equal(sorted_keys[1:], sorted_keys[:-1], out=flag[1:])
    idx = np.flatnonzero(flag)
    cnt = np.diff(np.append(idx, n))
    return sorted_keys[idx], cnt.astype(np.int64)


def _merge_weighted(parts: list[tuple[np.ndarray, np.ndarray, int]]) -> tuple[np.ndarray, np.ndarray]:
    """Mehrere (Schlüssel sortiert, Zähler, Gewicht) -> vereinigte Schlüssel, gewichtete Summen."""
    parts = [(k, c, w) for k, c, w in parts if len(k)]
    if not parts:
        return np.empty(0, np.uint64), np.empty(0, np.int64)
    if len(parts) == 1:
        k, c, w = parts[0]
        return k, c * w
    keys = np.concatenate([k for k, _, _ in parts])
    cnt = np.concatenate([c * w for _, c, w in parts])
    order = np.argsort(keys, kind="stable")  # Timsort: nutzt die sortierten Läufe
    keys, cnt = keys[order], cnt[order]
    del order
    flag = np.empty(len(keys), bool)
    flag[0] = True
    np.not_equal(keys[1:], keys[:-1], out=flag[1:])
    idx = np.flatnonzero(flag)
    return keys[idx], np.add.reduceat(cnt, idx)


def _count_ngrams(ids: np.ndarray, n: int, chunk: int = 6_000_000) -> tuple[np.ndarray, np.ndarray]:
    """Zählt gültige n-Gramme eines ID-Stroms blockweise (je Block sortieren, dann Läufe verschmelzen)."""
    pk: list[np.ndarray] = []
    pc_: list[np.ndarray] = []
    for i0 in range(0, len(ids), chunk):
        k = _windows(ids[i0: i0 + chunk + n - 1], n)
        if not len(k):
            continue
        k.sort()
        uk, uc = _runs(k)
        pk.append(uk)
        pc_.append(uc)
    if not pk:
        return np.empty(0, np.uint64), np.empty(0, np.int64)
    if len(pk) == 1:
        return pk[0], pc_[0]
    return _merge_weighted([(k, c, 1) for k, c in zip(pk, pc_)])


def _lookup(sorted_keys: np.ndarray, q: np.ndarray, chunk: int = 4_000_000) -> tuple[np.ndarray, np.ndarray]:
    """Positionen und Treffer-Maske von q in sorted_keys (blockweise gegen Zwischenspeicher-Spitzen)."""
    pos = np.empty(len(q), np.int64)
    hit = np.empty(len(q), bool)
    n = len(sorted_keys)
    for i in range(0, len(q), chunk):
        qq = q[i: i + chunk]
        p = np.searchsorted(sorted_keys, qq)
        np.minimum(p, n - 1, out=p)
        pos[i: i + chunk] = p
        hit[i: i + chunk] = sorted_keys[p] == qq
    return pos, hit


def _estimate_discounts(counts: np.ndarray) -> tuple[float, float, float]:
    """Modifizierte KN-Rabatte (Chen & Goodman) aus den Zähler-Zählern n1..n4 mit Rückfallwerten."""
    nn = np.bincount(np.minimum(counts, 5).astype(np.int64), minlength=6)
    n1, n2, n3, n4 = (float(nn[i]) for i in range(1, 5))
    if n1 < 1 or n2 < 1:
        return 0.5, 1.0, 1.5
    y = n1 / (n1 + 2 * n2)
    d1 = 1 - 2 * y * n2 / n1
    d2 = 2 - 3 * y * n3 / n2 if n3 > 0 else d1 + 0.5
    d3 = 3 - 4 * y * n4 / n3 if n3 > 0 and n4 > 0 else d2
    return (float(np.clip(d1, 0.05, 0.99)), float(np.clip(d2, 0.05, 1.99)), float(np.clip(d3, 0.05, 2.99)))


def _disc(a: np.ndarray, d: tuple[float, float, float]) -> np.ndarray:
    """Rabatt je Zähler (0 für Zähler 0)."""
    out = np.where(a >= 3, d[2], np.where(a == 2, d[1], np.where(a == 1, d[0], 0.0)))
    return out.astype(np.float64, copy=False)


def _groups(ctx: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Sortierte Kontext-Schlüssel -> (Startindizes der Gruppen, Gruppen-ID je Element)."""
    flag = np.empty(len(ctx), bool)
    flag[0] = True
    np.not_equal(ctx[1:], ctx[:-1], out=flag[1:])
    return np.flatnonzero(flag), np.cumsum(flag, dtype=np.int32) - 1


# -------------------------------------------------------------------------- Tabellen/Abfrage ----
class _Tables:
    """Rohe Tabellen einer (ggf. gekürzten) Ordnung; vektorisierte und skalare Abfrage (ln-Werte)."""

    def __init__(self, order: int, uni_p, uni_bow, bi_keys=None, bi_p=None, bi_bow=None, tri_keys=None, tri_p=None):
        self.order = order
        self.uni_p, self.uni_bow = uni_p, uni_bow
        self.bi_keys, self.bi_p, self.bi_bow = bi_keys, bi_p, bi_bow
        self.tri_keys, self.tri_p = tri_keys, tri_p

    def logprob_vec(self, h1: np.ndarray, h2: np.ndarray, w: np.ndarray, max_order: int | None = None) -> np.ndarray:
        """ln p(w | h1 h2) für ID-Arrays; h1/h2 = -1 wenn nicht vorhanden."""
        n_max = min(self.order, max_order or self.order)
        n = len(w)
        w = w.astype(np.int64, copy=False)
        h1 = h1.astype(np.int64, copy=False)
        h2 = h2.astype(np.int64, copy=False)
        res = np.full(n, np.nan)
        acc = np.zeros(n)
        if n_max >= 3 and self.tri_keys is not None and len(self.tri_keys):
            sel = np.flatnonzero((h1 >= 0) & (h2 >= 0))
            if len(sel):
                key = (h1[sel].astype(np.uint64) << _U(2 * ID_BITS)) | (h2[sel].astype(np.uint64) << _U(ID_BITS)) | w[sel].astype(np.uint64)
                pos, hit = _lookup(self.tri_keys, key)
                res[sel[hit]] = self.tri_p[pos[hit]]
                miss = sel[~hit]
                if len(miss) and self.bi_keys is not None and len(self.bi_keys):
                    ck = (h1[miss].astype(np.uint64) << _U(ID_BITS)) | h2[miss].astype(np.uint64)
                    cpos, chit = _lookup(self.bi_keys, ck)
                    acc[miss[chit]] += self.bi_bow[cpos[chit]]
        if n_max >= 2 and self.bi_keys is not None and len(self.bi_keys):
            sel = np.flatnonzero(np.isnan(res) & (h2 >= 0))
            if len(sel):
                key = (h2[sel].astype(np.uint64) << _U(ID_BITS)) | w[sel].astype(np.uint64)
                pos, hit = _lookup(self.bi_keys, key)
                res[sel[hit]] = acc[sel[hit]] + self.bi_p[pos[hit]]
                miss = sel[~hit]
                acc[miss] += self.uni_bow[h2[miss]]
        rest = np.flatnonzero(np.isnan(res))
        res[rest] = acc[rest] + self.uni_p[w[rest]]
        return res

    def logprob(self, h1: int, h2: int, w: int) -> float:
        """Skalare Variante von logprob_vec (für den Decoder; ohne numpy-Overhead wo möglich)."""
        acc = 0.0
        if self.order >= 3 and h1 >= 0 and h2 >= 0 and self.tri_keys is not None and len(self.tri_keys):
            key = _U((h1 << (2 * ID_BITS)) | (h2 << ID_BITS) | w)
            tk = self.tri_keys
            i = int(tk.searchsorted(key))
            if i < len(tk) and tk[i] == key:
                return float(self.tri_p[i])
            if self.bi_keys is not None and len(self.bi_keys):
                ck = _U((h1 << ID_BITS) | h2)
                bk = self.bi_keys
                j = int(bk.searchsorted(ck))
                if j < len(bk) and bk[j] == ck:
                    acc += float(self.bi_bow[j])
        if self.order >= 2 and h2 >= 0 and self.bi_keys is not None and len(self.bi_keys):
            key = _U((h2 << ID_BITS) | w)
            bk = self.bi_keys
            i = int(bk.searchsorted(key))
            if i < len(bk) and bk[i] == key:
                return acc + float(self.bi_p[i])
            acc += float(self.uni_bow[h2])
        return acc + float(self.uni_p[w])


# ----------------------------------------------------------------------- Trainiertes Modell ----
class _FullModel:
    """Ungekürztes KN-Modell mit Pruning-Gewinnen je n-Gramm (Zwischenergebnis von ``NGramLM.train_full``)."""

    def __init__(self, order: int, vocab: list[str], discounts: dict[int, tuple], keys: dict, p: dict, score: dict, info: dict):
        self.order, self.vocab, self.discounts = order, vocab, discounts
        self.keys, self.p, self.score = keys, p, score
        self.info = info

    def n_entries(self, theta: Sequence[float] | float | None = None) -> dict[int, int]:
        th = _thetas(self.order, theta)
        out = {1: len(self.vocab)}
        keep = self._keep(th)
        for n in range(2, self.order + 1):
            out[n] = int(keep[n].sum())
        return out

    def _keep(self, th: dict[int, float]) -> dict[int, np.ndarray]:
        keep: dict[int, np.ndarray] = {}
        is_ctx: np.ndarray | None = None
        for n in range(self.order, 1, -1):
            k = self.score[n] >= th[n]
            if is_ctx is not None:
                k |= is_ctx
            keep[n] = k
            if n >= 3:  # Kontexte der behaltenen n-Gramme müssen in Ordnung n-1 stehen bleiben
                ctx = np.unique(self.keys[n][k] >> _U(ID_BITS))
                pos, hit = _lookup(self.keys[n - 1], ctx)
                is_ctx = np.zeros(len(self.keys[n - 1]), bool)
                is_ctx[pos[hit]] = True
        return keep

    def prune(self, theta: Sequence[float] | float | None = None, dtype=np.float16, params: dict | None = None) -> "NGramLM":
        """Gekürztes, neu normiertes Modell. ``theta``: Mindestgewinn (nats Trainings-Log-Likelihood) je n-Gramm;
        Zahl = für alle Ordnungen, Liste = [Bigramme, Trigramme], None = kein Pruning."""
        th = _thetas(self.order, theta)
        keep = self._keep(th)
        V = len(self.vocab)
        uni_p = np.full(V, LOG_ZERO, np.float64)
        p1 = self.p[1].astype(np.float64)
        pos_p = p1 > 0
        uni_p[pos_p] = np.log(p1[pos_p])
        uni_bow = np.ones(V, np.float64)
        bi_keys = bi_p = bi_bow = tri_keys = tri_p = None
        tables = _Tables(1, uni_p.astype(np.float32), np.zeros(V, np.float32))
        if self.order >= 2:
            k2 = keep[2]
            bi_keys = self.keys[2][k2]
            bi_pl = self.p[2][k2].astype(np.float64)
            # Backoff-Gewichte der Unigramm-Kontexte: (1 - sum p2) / (1 - sum p1(w2))
            w1 = (bi_keys >> _U(ID_BITS)).astype(np.int64)
            w2 = (bi_keys & _U(ID_MASK)).astype(np.int64)
            if len(bi_keys):
                starts, _ = _groups(w1)
                s2 = np.add.reduceat(bi_pl, starts)
                s1 = np.add.reduceat(p1[w2], starts)
                uni_bow[w1[starts]] = np.maximum(1 - s2, 1e-12) / np.maximum(1 - s1, 1e-12)
            bi_p = np.log(bi_pl)
            bi_bow = np.ones(len(bi_keys), np.float64)
            tables = _Tables(2, uni_p, np.log(uni_bow), bi_keys, bi_p, bi_bow)
        if self.order >= 3:
            k3 = keep[3]
            tri_keys = self.keys[3][k3]
            tri_pl = self.p[3][k3].astype(np.float64)
            ctx = tri_keys >> _U(ID_BITS)
            if len(tri_keys):
                starts, _ = _groups(ctx)
                w2 = ((tri_keys >> _U(ID_BITS)) & _U(ID_MASK)).astype(np.int64)
                w3 = (tri_keys & _U(ID_MASK)).astype(np.int64)
                low = np.exp(tables.logprob_vec(np.full(len(w3), -1, np.int64), w2, w3))
                s3 = np.add.reduceat(tri_pl, starts)
                s2 = np.add.reduceat(low, starts)
                cpos, chit = _lookup(bi_keys, ctx[starts])
                assert chit.all(), "Kontext-Bigramm fehlt (Pruning-Invariante verletzt)"
                bi_bow[cpos] = np.maximum(1 - s3, 1e-12) / np.maximum(1 - s2, 1e-12)
            tri_p = np.log(tri_pl)
        meta = dict(self.info)
        meta.update(order=self.order, theta={str(k): v for k, v in th.items()}, discounts={str(k): list(v) for k, v in self.discounts.items()},
                    dtype=np.dtype(dtype).name, params=params or {})
        lm = NGramLM(
            self.vocab, self.order,
            _Tables(
                self.order,
                uni_p.astype(np.float32),
                np.log(uni_bow).astype(np.float32),
                bi_keys,
                None if bi_p is None else bi_p.astype(dtype),
                None if bi_bow is None else np.log(bi_bow).astype(dtype),
                tri_keys,
                None if tri_p is None else tri_p.astype(dtype),
            ),
            meta,
        )
        return lm


def _thetas(order: int, theta) -> dict[int, float]:
    if theta is None:
        return {n: -np.inf for n in range(2, order + 1)}
    if isinstance(theta, (int, float)):
        return {n: float(theta) for n in range(2, order + 1)}
    vals = list(theta)
    return {n: float(vals[min(n - 2, len(vals) - 1)]) for n in range(2, order + 1)}


# ----------------------------------------------------------------------------------- Modell ----
class NGramLM:
    """Wort-n-Gramm-Sprachmodell (Ordnung 1-3). Training: ``NGramLM.train``; Abfrage: ``score``; Datei: ``save``/``load``."""

    def __init__(self, vocab: list[str], order: int, tables: _Tables, meta: dict | None = None):
        self.vocab = vocab
        self.order = order
        self.tables = tables
        self.meta = meta or {}
        self.word2id = {w: i for i, w in enumerate(vocab)}
        self._cache: dict[tuple[int, int, int], float] = {}
        self._cache_max = 2_000_000
        self._sorted: list[str] | None = None

    # ---------------------------------------------------------------- Eigenschaften ----
    @property
    def vocab_size(self) -> int:
        return len(self.vocab)

    def __contains__(self, word: str) -> bool:
        return self.word2id.get(word, UNK_ID) > EOS_ID

    has_word = __contains__

    def has_prefix(self, prefix: str) -> bool:
        """Ist ``prefix`` Anfang (oder ganzes Wort) mindestens eines Vokabularworts? (Lexikon-Präfixbaum per Bisektion)"""
        s = self._sorted
        if s is None:
            s = self._sorted = sorted(w for w in self.vocab[N_SPECIAL:])
        i = bisect.bisect_left(s, prefix)
        return i < len(s) and s[i].startswith(prefix)

    def word_id(self, word: str) -> int:
        return self.word2id.get(word, UNK_ID)

    def n_entries(self) -> dict[int, int]:
        t = self.tables
        return {1: len(self.vocab), 2: 0 if t.bi_keys is None else len(t.bi_keys), 3: 0 if t.tri_keys is None else len(t.tri_keys)}

    # ------------------------------------------------------------------- Abfrage ----
    def score_ids(self, h1: int, h2: int, w: int) -> float:
        """ln p(w | h1 h2) mit Wort-IDs (-1 = nicht vorhanden), mit Cache."""
        key = (h1, h2, w)
        v = self._cache.get(key)
        if v is None:
            v = self.tables.logprob(h1, h2, w)
            if len(self._cache) >= self._cache_max:
                self._cache.clear()
            self._cache[key] = v
        return v

    def score(self, history: Sequence[str], word: str) -> float:
        """ln p(word | history); history = vorangehende Wörter (Tupel, ``<s>`` am Satzanfang erlaubt)."""
        w2i = self.word2id
        h = [w2i.get(x, UNK_ID) for x in history[-(self.order - 1):]] if self.order > 1 else []
        h1, h2 = (h[-2] if len(h) >= 2 else -1), (h[-1] if h else -1)
        return self.score_ids(h1, h2, w2i.get(word, UNK_ID))

    def score_sentence(self, words: Sequence[str], bos: bool = True, eos: bool = True) -> float:
        """ln-Wahrscheinlichkeit eines Satzes (mit ``</s>``)."""
        hist: list[str] = [BOS] if bos else []
        total = 0.0
        for w in list(words) + ([EOS] if eos else []):
            total += self.score(tuple(hist), w)
            hist.append(w)
        return total

    def normalization(self, history: Sequence[str] = ()) -> float:
        """Summe von p(w|history) über das Vokabular ohne ``<s>`` (sollte ≈ 1 sein)."""
        w2i = self.word2id
        h = [w2i.get(x, UNK_ID) for x in history[-(self.order - 1):]] if self.order > 1 else []
        h1, h2 = (h[-2] if len(h) >= 2 else -1), (h[-1] if h else -1)
        V = len(self.vocab)
        w = np.arange(V, dtype=np.int64)
        lp = self.tables.logprob_vec(np.full(V, h1, np.int64), np.full(V, h2, np.int64), w)
        lp[BOS_ID] = LOG_ZERO
        return float(np.exp(lp).sum())

    def perplexity(self, sentences: Iterable[str] | str | os.PathLike, max_order: int | None = None) -> dict:
        """Perplexität auf Sätzen (Liste/Datei, normalisiert; ``</s>`` zählt als Token; OOV -> ``<unk>``)."""
        if isinstance(sentences, (str, os.PathLike)) and os.path.exists(str(sentences)):
            lines = [l.strip() for l in open(sentences, encoding="utf-8") if l.strip()]
        else:
            lines = [s.strip() for s in sentences if s.strip()]
        vindex = _VocabIndex(self.vocab)
        ids = _lines_to_ids(lines, vindex).astype(np.int64)
        n = len(ids)
        if n < 2:
            return {"ppl": float("nan"), "ppl_words": float("nan"), "n_words": 0, "n_sentences": 0, "oov_rate": 0.0, "avg_ln": float("nan")}
        pos = np.flatnonzero(ids[1:] != BOS_ID) + 1  # vorhergesagte Positionen (alles ausser <s>)
        h2 = ids[pos - 1]
        h1 = np.where(pos >= 2, ids[np.maximum(pos - 2, 0)], -1)
        h1 = np.where(h2 == BOS_ID, -1, h1)  # vor <s> kein weiterer Kontext
        w = ids[pos]
        total, count, total_eos = 0.0, 0, 0.0
        for i in range(0, len(w), 4_000_000):
            wi = w[i: i + 4_000_000]
            lp = self.tables.logprob_vec(h1[i: i + 4_000_000], h2[i: i + 4_000_000], wi, max_order=max_order)
            total += float(lp.sum())
            total_eos += float(lp[wi == EOS_ID].sum())
            count += len(lp)
        n_sent = int((w == EOS_ID).sum())
        n_words = count - n_sent
        return {
            "ppl": math.exp(-total / count),  # inkl. </s>
            "ppl_words": math.exp(-(total - total_eos) / max(n_words, 1)),  # nur Wörter (ohne </s>-Vorhersagen)
            "n_words": n_words,
            "n_sentences": n_sent,
            "oov_rate": int((w == UNK_ID).sum()) / max(n_words, 1),
            "avg_ln": total / count,
        }

    # ------------------------------------------------------------------- Training ----
    @classmethod
    def train_full(
        cls,
        corpus_files: Sequence[str | os.PathLike | tuple[str | os.PathLike, int]],
        vocab_size: int = 200_000,
        order: int = 3,
        *,
        vocab: Sequence[str] | str | os.PathLike | None = None,
        min_count: int = 1,
        discounts: dict[int, tuple[float, float, float]] | None = None,
        discount_source: str = "weighted",
        block_lines: int = 300_000,
        verbose: bool = False,
    ) -> _FullModel:
        """Zählen + Kneser-Ney-Schätzung ohne Pruning. ``corpus_files``: Pfade oder ``(Pfad, ganzzahliges Gewicht)``.
        ``vocab``: fertige Wortliste/Datei (``Wort<TAB>Zähler``) statt Zählen; ``discounts``: feste Rabatte je Ordnung (Tests).
        ``discount_source``: "weighted" (Standard) = Rabatte aus den gewichteten Zählern; "first" = aus den ungewichteten Zählern
        der ersten Quelle (Messung: MLS-Held-out-Perplexität 993 vs 1008, deshalb "weighted")."""
        if not 1 <= order <= 3:
            raise ValueError("order muss 1..3 sein")
        files = [(f, 1) if isinstance(f, (str, os.PathLike)) else (f[0], int(f[1])) for f in corpus_files]
        t0 = time.time()

        def log(msg: str) -> None:
            if verbose:
                print(f"[LM {time.time() - t0:6.1f}s] {msg}", flush=True)

        if vocab is None:
            words = select_vocab(count_words(files, block_lines), vocab_size, min_count)
        elif isinstance(vocab, (str, os.PathLike)):
            words = load_vocab_file(vocab, vocab_size, min_count)
        else:
            words = list(vocab)
            if words[:3] != [UNK, BOS, EOS]:
                words = [UNK, BOS, EOS] + [w for w in words if w not in (UNK, BOS, EOS)]
        if len(words) > MAX_VOCAB:
            raise ValueError("Vokabular zu gross für 18-Bit-IDs")
        V = len(words)
        log(f"Vokabular {V} Wörter")
        vindex = _VocabIndex(words)

        # Zählen je Quelle und Ordnung (blockweise)
        parts: dict[int, list[tuple[np.ndarray, np.ndarray, int]]] = {n: [] for n in range(1, order + 1)}
        n_tokens = n_sent = n_unk = 0
        for path, wgt in files:
            ids = _encode_file(path, vindex, block_lines)
            n_tokens += int(((ids > EOS_ID)).sum()) * wgt
            n_unk += int((ids == UNK_ID).sum()) * wgt
            n_sent += int((ids == EOS_ID).sum()) * wgt
            log(f"{Path(path).name}: {len(ids)} IDs kodiert")
            for n in range(1, order + 1):
                k, c = _count_ngrams(ids, n)
                parts[n].append((k, c, wgt))
            del ids
            log(f"{Path(path).name}: gezählt " + ", ".join(f"{n}-Gramme {sum(len(p[0]) for p in parts[n])}" for n in parts))

        # adjustierte Zähler a_n (Höchstordnung roh, darunter Fortsetzungszähler; <s>-Anfänge roh)
        adj: dict[int, np.ndarray] = {}
        keys: dict[int, np.ndarray] = {}
        dcounts: dict[int, np.ndarray] = {}  # ungewichtete Zähler der ersten Quelle für die Rabattschätzung
        for n in range(order, 0, -1):
            keys[n], raw_c = _merge_weighted(parts[n])
            if n == order:
                adj[n] = raw_c
                dcounts[n] = parts[n][0][1]
            else:
                dk_parts = []
                for (hk, _, w_) in parts[n + 1]:
                    suffix = hk & _U(_mask(n))
                    suffix.sort()
                    dk, dc = _runs(suffix)
                    dk_parts.append((dk, dc, w_))
                dcounts[n] = dk_parts[0][1]
                dk, dc = _merge_weighted(dk_parts)
                a = raw_c.copy()
                first = keys[n] >> _U(ID_BITS * (n - 1)) if n > 1 else keys[n]
                is_bos = first == _U(BOS_ID)
                pos, hit = _lookup(dk, keys[n])
                use = hit & ~is_bos
                a[use] = dc[pos[use]]
                if n == 1:
                    a[is_bos] = 0  # <s> wird nie vorhergesagt
                missing = ~hit & ~is_bos
                if missing.any():
                    raise AssertionError(f"{int(missing.sum())} {n}-Gramme ohne Fortsetzungszähler")
                adj[n] = a
                del dk, dc, pos, hit, use
            if n + 1 in parts:
                parts[n + 1] = []
            log(f"{n}-Gramme: {len(keys[n])} verschiedene")
        del parts

        # Rabatte
        def _disc_for(n: int):
            if discounts and n in discounts:
                return tuple(discounts[n])
            src = dcounts[n] if discount_source == "first" else adj[n][adj[n] > 0]
            return _estimate_discounts(src)

        disc = {n: _disc_for(n) for n in range(1, order + 1)}
        del dcounts
        log("Rabatte " + ", ".join(f"D{n}=({d[0]:.3f},{d[1]:.3f},{d[2]:.3f})" for n, d in disc.items()))

        # Unigramme (dichtes Array über alle IDs)
        a1 = np.zeros(V, np.float64)
        a1[keys[1].astype(np.int64)] = adj[1]
        a1[BOS_ID] = 0
        del keys[1], adj[1]
        tot = a1.sum()
        d1 = _disc(a1, disc[1])
        gamma1 = d1.sum() / tot
        p1 = np.maximum(a1 - d1, 0) / tot + gamma1 / (V - 1)  # gleichverteilter Rest über alle Wörter ausser <s>
        p1[BOS_ID] = 0.0
        out_p: dict[int, np.ndarray] = {1: p1}
        out_score: dict[int, np.ndarray] = {}
        out_keys: dict[int, np.ndarray] = {}

        for n in range(2, order + 1):
            kk = keys[n]
            a = adj.pop(n).astype(np.float64)
            ctx = kk >> _U(ID_BITS)
            starts, gid = _groups(ctx)
            dv = _disc(a, disc[n])
            tot_g = np.add.reduceat(a, starts)
            gamma_g = np.add.reduceat(dv, starts) / tot_g  # Backoff-Gewicht je Kontext
            sfx = kk & _U(_mask(n - 1))
            if n == 2:
                low = p1[sfx.astype(np.int64)]
            else:
                pos, hit = _lookup(out_keys[n - 1], sfx)
                if not hit.all():
                    raise AssertionError("Suffix fehlt in niedrigerer Ordnung")
                low = out_p[n - 1][pos]
                del pos, hit
            del sfx
            gam_e = gamma_g[gid]
            p = np.maximum(a - dv, 0) / tot_g[gid] + gam_e * low
            sc = a * np.log(p / (gam_e * low))  # Gewinn der Trainings-Log-Likelihood gegenüber dem Backoff
            out_keys[n] = kk
            out_p[n] = p.astype(np.float32)
            out_score[n] = sc.astype(np.float32)
            del a, ctx, starts, gid, dv, tot_g, gamma_g, gam_e, low, p, sc
            log(f"Ordnung {n}: Wahrscheinlichkeiten berechnet ({len(kk)} Einträge)")
        info = dict(
            vocab_size=V, n_tokens=n_tokens, n_sentences=n_sent, n_unk_tokens=n_unk,
            files=[[str(f), w] for f, w in files], entries_full={str(n): len(out_keys[n]) for n in out_keys},
            train_seconds=round(time.time() - t0, 1),
        )
        return _FullModel(order, words, disc, out_keys, out_p, out_score, info)

    @classmethod
    def train(
        cls,
        corpus_files: Sequence[str | os.PathLike | tuple[str | os.PathLike, int]],
        vocab_size: int = 200_000,
        order: int = 3,
        prune: Sequence[float] | float | None = None,
        dtype=np.float16,
        **kw,
    ) -> "NGramLM":
        """Wie ``train_full(...).prune(prune)``; ``prune`` = Mindest-Gewinn (nats) je n-Gramm (Zahl oder [Bi, Tri]);
        ``dtype`` = Genauigkeit der Bi-/Trigramm-Tabellen (float16 spart Platz)."""
        full = cls.train_full(corpus_files, vocab_size, order, **kw)
        return full.prune(prune, dtype=dtype, params={"prune": prune, "vocab_size": vocab_size})

    # ------------------------------------------------------------------ Speichern ----
    def save(self, path: str | os.PathLike, dtype: str | None = None) -> int:
        """Schreibt das Modell als komprimiertes npz (Pfad frei wählbar, z. B. ``lm.bin``); gibt die Dateigrösse zurück."""
        t = self.tables
        dt = np.dtype(dtype or self.meta.get("dtype", "float16"))
        meta = dict(self.meta)
        meta.update(format="stimme-ngram-lm", version=FORMAT_VERSION, order=self.order, dtype=dt.name, entries=self.n_entries())
        arrays = {
            "meta": np.frombuffer(json.dumps(meta, ensure_ascii=False).encode("utf-8"), np.uint8),
            "vocab": np.frombuffer("\n".join(self.vocab).encode("utf-8"), np.uint8),
            "uni_p": t.uni_p.astype(np.float32),
            "uni_bow": t.uni_bow.astype(np.float32),
        }
        if t.bi_keys is not None:
            arrays.update(bi_keys=t.bi_keys, bi_p=t.bi_p.astype(dt), bi_bow=t.bi_bow.astype(dt))
        if t.tri_keys is not None:
            arrays.update(tri_keys=t.tri_keys, tri_p=t.tri_p.astype(dt))
        p = Path(path)
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_name(p.name + ".tmp")
        with open(tmp, "wb") as f:
            np.savez_compressed(f, **arrays)
        os.replace(tmp, p)
        return p.stat().st_size

    @classmethod
    def load(cls, path: str | os.PathLike) -> "NGramLM":
        with np.load(path, allow_pickle=False) as z:
            meta = json.loads(bytes(z["meta"]).decode("utf-8"))
            if meta.get("format") != "stimme-ngram-lm" or meta.get("version") != FORMAT_VERSION:
                raise ValueError(f"Unbekanntes LM-Format in {path}")
            vocab = bytes(z["vocab"]).decode("utf-8").split("\n")
            g = lambda k: z[k] if k in z.files else None  # noqa: E731
            tables = _Tables(meta["order"], z["uni_p"], z["uni_bow"], g("bi_keys"), g("bi_p"), g("bi_bow"), g("tri_keys"), g("tri_p"))
        return cls(vocab, meta["order"], tables, meta)
