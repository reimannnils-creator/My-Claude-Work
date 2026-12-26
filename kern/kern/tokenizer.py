"""Kern-Tokenizer: eigener Byte-Level-BPE, von Grund auf implementiert.

Aufbau
------
* Text wird mit einem Regex (gleiches Muster wie der "qwen2"-Pre-Tokenizer von
  llama.cpp: Ziffern einzeln, Buchstabenfolgen, Satzzeichen, Leerraum) in
  Stücke zerlegt. Dadurch lässt sich das Modell später verlustfrei nach GGUF
  (llama.cpp / Ollama) und ins Hugging-Face-Format exportieren.
* Jedes Stück wird als UTF-8-Bytes behandelt (256 Basis-Token, damit ist jeder
  beliebige Text darstellbar, auch Emojis und Code).
* Gelernt werden Merges (Paar -> neues Token). Beim Kodieren wird immer das
  Paar mit dem niedrigsten Rang zuerst zusammengefügt (Standard-BPE, identisch
  zu Hugging Face `tokenizers` und llama.cpp).
* Spezialtoken (<|endoftext|>, <|im_start|>, <|im_end|> ...) entstehen nie aus
  normalem Text. Sie werden nur vom Chat-Formatierer direkt eingefügt. Ein
  Nutzer kann sie also nicht in den Text "einschmuggeln".

Datei-Format: JSON mit Muster, Merges (als Token-ID-Paare) und Spezialtoken.
"""
from __future__ import annotations

import heapq
import json
import os
from collections import Counter
from typing import Dict, Iterable, Iterator, List, Optional, Sequence, Tuple

try:  # `regex` kann Unicode-Klassen wie \p{L}; auf Kaggle vorinstalliert.
    import regex as _re
except ImportError as e:  # pragma: no cover
    raise ImportError("Bitte 'pip install regex' ausführen.") from e

# Gleiches Verhalten wie llama.cpp LLAMA_VOCAB_PRE_TYPE_QWEN2.
PATTERN = (
    r"(?:'[sS]|'[tT]|'[rR][eE]|'[vV][eE]|'[mM]|'[lL][lL]|'[dD])"
    r"|[^\r\n\p{L}\p{N}]?\p{L}+"
    r"|\p{N}"
    r"| ?[^\s\p{L}\p{N}]+[\r\n]*"
    r"|\s*[\r\n]+"
    r"|\s+(?!\S)"
    r"|\s+"
)

SPECIAL_TOKENS: List[str] = [
    "<|endoftext|>",  # Dokumentgrenze / BOS / EOS beim Vortraining
    "<|im_start|>",  # Beginn einer Chat-Nachricht (ChatML)
    "<|im_end|>",  # Ende einer Chat-Nachricht (ChatML) = EOS im Chat
    "<|pad|>",
    "<|tool_call|>",
    "<|/tool_call|>",
    "<|tool_result|>",
    "<|/tool_result|>",
] + [f"<|reserved_{i}|>" for i in range(8)]


def bytes_to_unicode() -> Dict[int, str]:
    """GPT-2-Abbildung Byte -> druckbares Unicode-Zeichen (für HF/GGUF-Export)."""
    bs = list(range(ord("!"), ord("~") + 1)) + list(range(ord("¡"), ord("¬") + 1)) + list(range(ord("®"), ord("ÿ") + 1))
    cs = bs[:]
    n = 0
    for b in range(256):
        if b not in bs:
            bs.append(b)
            cs.append(256 + n)
            n += 1
    return {b: chr(c) for b, c in zip(bs, cs)}


class Tokenizer:
    def __init__(self, merges: Sequence[Tuple[int, int]], special_tokens: Sequence[str] = SPECIAL_TOKENS,
                 pattern: str = PATTERN):
        self.pattern = pattern
        self._re = _re.compile(pattern)
        # Token-Bytes aufbauen. Ein Merge kann ein bereits existierendes Token
        # erzeugen; dann wird keine neue ID vergeben (wie bei HF tokenizers).
        self.id_to_bytes: List[bytes] = [bytes([i]) for i in range(256)]
        bytes_to_id: Dict[bytes, int] = {b: i for i, b in enumerate(self.id_to_bytes)}
        self.merges: List[Tuple[int, int]] = []
        self.merge_rank: Dict[Tuple[int, int], Tuple[int, int]] = {}  # paar -> (rang, neue id)
        for rank, (a, b) in enumerate(merges):
            a, b = int(a), int(b)
            nb = self.id_to_bytes[a] + self.id_to_bytes[b]
            nid = bytes_to_id.get(nb)
            if nid is None:
                nid = len(self.id_to_bytes)
                self.id_to_bytes.append(nb)
                bytes_to_id[nb] = nid
            self.merges.append((a, b))
            if (a, b) not in self.merge_rank:
                self.merge_rank[(a, b)] = (rank, nid)
        self.n_regular = len(self.id_to_bytes)
        self.special_tokens = list(special_tokens)
        self.special_to_id = {s: self.n_regular + i for i, s in enumerate(self.special_tokens)}
        self.id_to_special = {v: k for k, v in self.special_to_id.items()}
        self._bytes_to_id = bytes_to_id
        self._cache: Dict[str, List[int]] = {}

    # ------------------------------------------------------------------ Eigenschaften
    @property
    def vocab_size(self) -> int:
        return self.n_regular + len(self.special_tokens)

    @property
    def eot_id(self) -> int:
        return self.special_to_id["<|endoftext|>"]

    @property
    def im_start_id(self) -> int:
        return self.special_to_id["<|im_start|>"]

    @property
    def im_end_id(self) -> int:
        return self.special_to_id["<|im_end|>"]

    @property
    def pad_id(self) -> int:
        return self.special_to_id["<|pad|>"]

    def special(self, name: str) -> int:
        return self.special_to_id[name]

    # ------------------------------------------------------------------ Kodieren
    def _bpe(self, piece: bytes) -> List[int]:
        ids = list(piece)
        if len(ids) < 2:
            return ids
        mr = self.merge_rank
        while len(ids) >= 2:
            best = None
            best_rank = None
            for i in range(len(ids) - 1):
                r = mr.get((ids[i], ids[i + 1]))
                if r is not None and (best_rank is None or r[0] < best_rank):
                    best_rank = r[0]
                    best = r
            if best is None:
                break
            # Alle nicht überlappenden Vorkommen des besten Paares von links zusammenfügen.
            a_b = self.merges[best_rank]
            new_id = best[1]
            out = []
            i = 0
            n = len(ids)
            while i < n:
                if i < n - 1 and ids[i] == a_b[0] and ids[i + 1] == a_b[1]:
                    out.append(new_id)
                    i += 2
                else:
                    out.append(ids[i])
                    i += 1
            ids = out
        return ids

    def encode(self, text: str) -> List[int]:
        """Kodiert normalen Text. Spezialtoken im Text werden als normaler Text behandelt."""
        out: List[int] = []
        cache = self._cache
        for piece in self._re.findall(text):
            ids = cache.get(piece)
            if ids is None:
                ids = self._bpe(piece.encode("utf-8"))
                if len(cache) < 2_000_000:
                    cache[piece] = ids
            out.extend(ids)
        return out

    def encode_batch(self, texts: Iterable[str]) -> List[List[int]]:
        return [self.encode(t) for t in texts]

    # ------------------------------------------------------------------ Dekodieren
    def token_bytes(self, i: int) -> bytes:
        if i < self.n_regular:
            return self.id_to_bytes[i]
        s = self.id_to_special.get(i)
        if s is None:
            raise ValueError(f"Unbekannte Token-ID {i}")
        return s.encode("utf-8")

    def decode_bytes(self, ids: Iterable[int], skip_special: bool = False) -> bytes:
        parts = []
        for i in ids:
            i = int(i)
            if i >= self.n_regular and skip_special:
                continue
            parts.append(self.token_bytes(i))
        return b"".join(parts)

    def decode(self, ids: Iterable[int], skip_special: bool = False) -> str:
        return self.decode_bytes(ids, skip_special).decode("utf-8", errors="replace")

    # ------------------------------------------------------------------ Chat-Format (ChatML)
    def render_chat(self, messages: Sequence[Dict[str, str]], add_generation_prompt: bool = True,
                    with_mask: bool = False):
        """Baut Token-IDs im ChatML-Format.

        <|im_start|>system\n...<|im_end|>\n<|im_start|>user\n...<|im_end|>\n<|im_start|>assistant\n

        with_mask=True liefert zusätzlich eine Maske (1 = Token gehört zur
        Assistenten-Antwort und soll im SFT gelernt werden, inkl. <|im_end|>).
        """
        ids: List[int] = []
        mask: List[int] = []
        nl = self.encode("\n")
        for m in messages:
            role = m["role"]
            if role not in ("system", "user", "assistant", "tool"):
                raise ValueError(f"Unbekannte Rolle: {role}")
            # Wie llama.cpp / HF / Ollama: der Text zwischen zwei Spezialtoken wird am Stück
            # kodiert ("rolle\ninhalt"), damit Training und Einsatz exakt dieselben Token sehen.
            seg = self.encode(role + "\n" + m["content"])
            head = self.encode(role + "\n")
            k = 0
            while k < len(head) and k < len(seg) and seg[k] == head[k]:
                k += 1
            # k = Länge des gemeinsamen Präfixes. Verschmilzt der Zeilenumbruch mit dem Inhalt
            # (Inhalt beginnt mit Leerraum), zählt das verschmolzene Token zum Inhalt.
            learn = 1 if role == "assistant" else 0
            ids.append(self.im_start_id)
            mask.append(0)
            ids += seg
            mask += [0] * k + [learn] * (len(seg) - k)
            ids.append(self.im_end_id)
            mask.append(learn)
            ids += nl
            mask += [0] * len(nl)
        if add_generation_prompt:
            gp = [self.im_start_id] + self.encode("assistant") + nl
            ids += gp
            mask += [0] * len(gp)
        return (ids, mask) if with_mask else ids

    # ------------------------------------------------------------------ Speichern / Laden
    def save(self, path: str) -> None:
        d = {
            "format": "kern-bpe-v1",
            "pattern": self.pattern,
            "merges": [list(m) for m in self.merges],
            "special_tokens": self.special_tokens,
            "vocab_size": self.vocab_size,
        }
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(d, f, ensure_ascii=False)
        os.replace(tmp, path)

    @classmethod
    def load(cls, path: str) -> "Tokenizer":
        with open(path, encoding="utf-8") as f:
            d = json.load(f)
        if d.get("format") != "kern-bpe-v1":
            raise ValueError("Unbekanntes Tokenizer-Format")
        tok = cls(d["merges"], d["special_tokens"], d["pattern"])
        if tok.vocab_size != d["vocab_size"]:
            raise ValueError("Vokabulargröße passt nicht zur Datei")
        return tok

    # ------------------------------------------------------------------ Export-Hilfen
    def token_strings(self) -> List[str]:
        """Token als GPT-2-Byte-Unicode-Strings (für tokenizer.json / GGUF)."""
        b2u = bytes_to_unicode()
        out = ["".join(b2u[b] for b in tb) for tb in self.id_to_bytes]
        out += self.special_tokens
        return out

    def merge_strings(self) -> List[str]:
        b2u = bytes_to_unicode()
        def s(i: int) -> str:
            return "".join(b2u[b] for b in self.id_to_bytes[i])
        return [f"{s(a)} {s(b)}" for a, b in self.merges]


# ====================================================================== Training
def _count_pieces(texts: Iterable[str], pattern: str) -> Counter:
    rx = _re.compile(pattern)
    c: Counter = Counter()
    for t in texts:
        c.update(rx.findall(t))
    return c


def _count_worker(args):
    texts, pattern = args
    return _count_pieces(texts, pattern)


def count_pieces_parallel(texts: Sequence[str], pattern: str = PATTERN, workers: int = 0,
                          chunk: int = 2000) -> Counter:
    workers = workers or max(1, (os.cpu_count() or 1))
    if workers == 1 or len(texts) < chunk:
        return _count_pieces(texts, pattern)
    import multiprocessing as mp
    jobs = [(texts[i:i + chunk], pattern) for i in range(0, len(texts), chunk)]
    total: Counter = Counter()
    ctx = mp.get_context("fork") if hasattr(os, "fork") else mp.get_context()
    with ctx.Pool(workers) as pool:
        for c in pool.imap_unordered(_count_worker, jobs):
            total.update(c)
    return total


def train_bpe(piece_counts: Counter, vocab_size: int, special_tokens: Sequence[str] = SPECIAL_TOKENS,
              min_frequency: int = 2, verbose: bool = True) -> List[Tuple[int, int]]:
    """Lernt BPE-Merges aus Häufigkeiten von Text-Stücken.

    Effizient: Paarzählung + Index Paar -> Wörter + Heap mit verzögertem
    Löschen. Jeder Merge aktualisiert nur die betroffenen Wörter.
    Gleichstand wird deterministisch aufgelöst (kleinere ID-Paare zuerst).
    """
    target_regular = vocab_size - len(special_tokens)
    if target_regular <= 256:
        raise ValueError("vocab_size zu klein")
    words: List[List[int]] = []
    freqs: List[int] = []
    for piece, cnt in piece_counts.items():
        b = piece.encode("utf-8")
        if len(b) >= 2:
            words.append(list(b))
            freqs.append(cnt)
    pair_count: Dict[Tuple[int, int], int] = {}
    pair_words: Dict[Tuple[int, int], set] = {}
    for wi, w in enumerate(words):
        f = freqs[wi]
        for i in range(len(w) - 1):
            p = (w[i], w[i + 1])
            pair_count[p] = pair_count.get(p, 0) + f
            s = pair_words.get(p)
            if s is None:
                pair_words[p] = {wi}
            else:
                s.add(wi)
    heap = [(-c, p) for p, c in pair_count.items()]
    heapq.heapify(heap)

    id_to_bytes: List[bytes] = [bytes([i]) for i in range(256)]
    bytes_to_id: Dict[bytes, int] = {b: i for i, b in enumerate(id_to_bytes)}
    merges: List[Tuple[int, int]] = []
    n_regular = 256
    import time
    t0 = time.time()
    while n_regular < target_regular and heap:
        negc, p = heapq.heappop(heap)
        c = pair_count.get(p, 0)
        if c != -negc:  # veralteter Eintrag
            if c > 0:
                heapq.heappush(heap, (-c, p))
            continue
        if c < min_frequency:
            break
        a, b = p
        nb = id_to_bytes[a] + id_to_bytes[b]
        nid = bytes_to_id.get(nb)
        if nid is None:
            nid = len(id_to_bytes)
            id_to_bytes.append(nb)
            bytes_to_id[nb] = nid
            n_regular += 1
        merges.append(p)
        affected = pair_words.pop(p, set())
        pair_count.pop(p, None)
        changed: Dict[Tuple[int, int], int] = {}
        for wi in affected:
            w = words[wi]
            f = freqs[wi]
            # alte Paare des Wortes abziehen
            for i in range(len(w) - 1):
                q = (w[i], w[i + 1])
                if q != p:
                    pair_count[q] -= f
                    changed[q] = pair_count[q]
            # zusammenfügen
            out = []
            i = 0
            n = len(w)
            while i < n:
                if i < n - 1 and w[i] == a and w[i + 1] == b:
                    out.append(nid)
                    i += 2
                else:
                    out.append(w[i])
                    i += 1
            words[wi] = out
            # neue Paare hinzufügen
            for i in range(len(out) - 1):
                q = (out[i], out[i + 1])
                pair_count[q] = pair_count.get(q, 0) + f
                changed[q] = pair_count[q]
                s = pair_words.get(q)
                if s is None:
                    pair_words[q] = {wi}
                else:
                    s.add(wi)
        for q, cq in changed.items():
            if cq > 0:
                heapq.heappush(heap, (-cq, q))
            else:
                pair_count.pop(q, None)
                pair_words.pop(q, None)
        if verbose and len(merges) % 2000 == 0:
            print(f"  merges={len(merges)} vocab={n_regular} count={c} t={time.time()-t0:.0f}s "
                  f"last={nb!r}", flush=True)
        if len(heap) > 4 * len(pair_count) + 1_000_000:  # Heap gelegentlich aufräumen
            heap = [(-cq, q) for q, cq in pair_count.items() if cq > 0]
            heapq.heapify(heap)
    return merges


def train_tokenizer(texts: Sequence[str], vocab_size: int, special_tokens: Sequence[str] = SPECIAL_TOKENS,
                    workers: int = 0, verbose: bool = True) -> Tokenizer:
    counts = count_pieces_parallel(texts, PATTERN, workers)
    if verbose:
        print(f"  {len(counts):,} verschiedene Stücke gezählt", flush=True)
    merges = train_bpe(counts, vocab_size, special_tokens, verbose=verbose)
    tok = Tokenizer(merges, special_tokens)
    return tok


class StreamDecoder:
    """Dekodiert Token für Token und gibt nur vollständige UTF-8-Zeichen aus."""

    def __init__(self, tok: Tokenizer, skip_special: bool = True):
        self.tok = tok
        self.skip_special = skip_special
        self.buf = b""

    def push(self, token_id: int) -> str:
        if token_id >= self.tok.n_regular and self.skip_special:
            return ""
        self.buf += self.tok.token_bytes(token_id)
        # längsten gültigen Präfix ausgeben
        for cut in range(len(self.buf), max(-1, len(self.buf) - 4), -1):
            try:
                s = self.buf[:cut].decode("utf-8")
            except UnicodeDecodeError:
                continue
            self.buf = self.buf[cut:]
            return s
        # mehr als 3 ungültige Bytes am Stück: ersetzen, damit nichts hängen bleibt
        s = self.buf.decode("utf-8", errors="replace")
        self.buf = b""
        return s

    def flush(self) -> str:
        s = self.buf.decode("utf-8", errors="replace")
        self.buf = b""
        return s
