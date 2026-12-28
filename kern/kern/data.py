"""Daten-Pipeline für Kern.

1. Quellen: Parquet-Dateien von Hugging Face (werden gestreamt, nicht gespeichert).
2. Tokenisieren -> Shards: `<name>_<nr>.bin` (uint16-Token, Dokumente durch
   <|endoftext|> getrennt) plus `manifest.json` mit Domäne und Token-Zahl.
3. Laden: `MixtureLoader` zieht Trainingsfenster (seq_len+1 Token) aus jeder
   Domäne gemäß Mischungsgewichten, deterministisch und fortsetzbar.
   `RowLoader` liest fertige SFT-Zeilen (Token + Lernmaske).
"""
from __future__ import annotations

import io
import json
import os
import random
import time
import urllib.request
import zlib
from typing import Dict, Iterable, Iterator, List, Optional, Sequence, Tuple

import numpy as np

HF = "https://huggingface.co"


# ============================================================================ Herunterladen
def http_get(url: str, retries: int = 6, timeout: int = 120) -> bytes:
    last = None
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "kern-data/1.0"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception as e:  # Netzwerkfehler: mit Pause erneut versuchen
            last = e
            time.sleep(min(60, 2 ** i))
    raise RuntimeError(f"Download fehlgeschlagen: {url}: {last}")


def hf_tree(repo: str, path: str, kind: str = "datasets") -> List[Dict]:
    """Dateiliste eines HF-Repos (rekursiv) über die öffentliche API."""
    out = []
    url = f"{HF}/api/{kind}/{repo}/tree/main/{path}?recursive=true&expand=false"
    while url:
        req = urllib.request.Request(url, headers={"User-Agent": "kern-data/1.0"})
        with urllib.request.urlopen(req, timeout=60) as r:
            out += json.loads(r.read().decode())
            link = r.headers.get("Link", "")
        url = None
        for part in link.split(","):
            if 'rel="next"' in part:
                url = part[part.find("<") + 1: part.find(">")]
    return [x for x in out if x.get("type") == "file"]


def parquet_files(repo: str, path: str) -> List[str]:
    files = [x["path"] for x in hf_tree(repo, path) if x["path"].endswith(".parquet")]
    return sorted(files)


class HTTPRangeFile(io.RawIOBase):
    """Lesbare, suchbare Datei über HTTP-Range-Anfragen (für Parquet: nur die
    benötigten Spalten werden übertragen). Blöcke werden zwischengespeichert."""

    BLOCK = 16 << 20

    def __init__(self, url: str, retries: int = 8):
        super().__init__()
        self.src = url
        self.retries = retries
        self._resolve()
        self.pos = 0
        self._cache: Dict[int, bytes] = {}

    def _resolve(self) -> None:
        last = None
        for i in range(self.retries):
            try:
                req = urllib.request.Request(self.src, headers={"User-Agent": "kern-data/1.0", "Range": "bytes=0-0"})
                with urllib.request.urlopen(req, timeout=60) as r:
                    self.url = r.geturl()  # nach Weiterleitung (signierte CDN-URL)
                    cr = r.headers.get("Content-Range", "")
                    self.size = int(cr.split("/")[-1]) if "/" in cr else int(r.headers["Content-Length"])
                return
            except Exception as e:
                last = e
                time.sleep(min(120, 3 * 2 ** i))
        raise RuntimeError(f"Kann {self.src} nicht öffnen: {last}")

    def _fetch(self, start: int, end: int) -> bytes:
        last = None
        for i in range(self.retries):
            try:
                req = urllib.request.Request(self.url, headers={"User-Agent": "kern-data/1.0",
                                                                "Range": f"bytes={start}-{end - 1}"})
                with urllib.request.urlopen(req, timeout=180) as r:
                    data = r.read()
                if len(data) != end - start:
                    raise IOError(f"kurze Antwort {len(data)} statt {end - start}")
                return data
            except Exception as e:
                last = e
                if "403" in str(e) or "410" in str(e):
                    self._resolve()  # signierte URL abgelaufen
                time.sleep(min(120, 3 * 2 ** i))
        raise RuntimeError(f"Range-Download fehlgeschlagen: {last}")

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, off, whence=0):
        if whence == 0:
            self.pos = off
        elif whence == 1:
            self.pos += off
        else:
            self.pos = self.size + off
        return self.pos

    def read(self, n=-1):
        if n is None or n < 0:
            n = self.size - self.pos
        n = max(0, min(n, self.size - self.pos))
        out = []
        p = self.pos
        end = p + n
        while p < end:
            b = p // self.BLOCK
            blk = self._cache.get(b)
            if blk is None:
                s = b * self.BLOCK
                blk = self._fetch(s, min(self.size, s + self.BLOCK))
                if len(self._cache) > 8:
                    self._cache.pop(next(iter(self._cache)))
                self._cache[b] = blk
            o = p - b * self.BLOCK
            take = min(end - p, len(blk) - o)
            out.append(blk[o:o + take])
            p += take
        self.pos = end
        return b"".join(out)

    def readinto(self, b):
        data = self.read(len(b))
        b[:len(data)] = data
        return len(data)


def iter_parquet_texts(repo: str, file: str, column: str = "text", batch_rows: int = 1024,
                       kind: str = "datasets") -> Iterator[str]:
    """Liest eine Textspalte einer Parquet-Datei auf HF, ohne die Datei ganz zu laden."""
    import pyarrow.parquet as pq
    url = f"{HF}/{kind}/{repo}/resolve/main/{file}" if kind == "datasets" else f"{HF}/{repo}/resolve/main/{file}"
    f = HTTPRangeFile(url)
    pf = pq.ParquetFile(f)
    for rb in pf.iter_batches(batch_size=batch_rows, columns=[column]):
        for t in rb.column(0).to_pylist():
            if t:
                yield t


def iter_jsonl_gz_texts(repo: str, file: str, field: str = "text", filt=None) -> Iterator[str]:
    """Liest .json.gz-Zeilen (z. B. common-pile) als Strom."""
    import gzip
    url = f"{HF}/datasets/{repo}/resolve/main/{file}"
    req = urllib.request.Request(url, headers={"User-Agent": "kern-data/1.0"})
    with urllib.request.urlopen(req, timeout=300) as r:
        with gzip.GzipFile(fileobj=r) as g:
            for line in io.TextIOWrapper(g, encoding="utf-8"):
                try:
                    d = json.loads(line)
                except ValueError:
                    continue
                if filt is not None and not filt(d):
                    continue
                t = d.get(field)
                if t:
                    yield t


# ============================================================================ Shards schreiben
class ShardWriter:
    def __init__(self, out_dir: str, name: str, domain: str, shard_tokens: int = 250_000_000):
        os.makedirs(out_dir, exist_ok=True)
        self.out_dir, self.name, self.domain = out_dir, name, domain
        self.shard_tokens = shard_tokens
        self.buf: List[np.ndarray] = []
        self.buf_len = 0
        self.idx = 0
        self.shards: List[Dict] = []
        self.total = 0

    def add(self, ids: Sequence[int]) -> None:
        a = np.asarray(ids, dtype=np.uint16)
        self.buf.append(a)
        self.buf_len += a.size
        self.total += a.size
        if self.buf_len >= self.shard_tokens:
            self.flush()

    def flush(self) -> None:
        if not self.buf_len:
            return
        arr = np.concatenate(self.buf)
        fn = f"{self.name}_{self.idx:04d}.bin"
        tmp = os.path.join(self.out_dir, fn + ".tmp")
        arr.tofile(tmp)
        os.replace(tmp, os.path.join(self.out_dir, fn))
        self.shards.append({"file": fn, "domain": self.domain, "tokens": int(arr.size)})
        self.idx += 1
        self.buf, self.buf_len = [], 0

    def close(self) -> List[Dict]:
        self.flush()
        return self.shards


def write_manifest(out_dir: str, shards: List[Dict], extra: Optional[Dict] = None) -> None:
    path = os.path.join(out_dir, "manifest.json")
    man = {"shards": [], "domains": {}}
    if os.path.exists(path):
        with open(path) as f:
            man = json.load(f)
    known = {s["file"] for s in man["shards"]}
    man["shards"] += [s for s in shards if s["file"] not in known]
    dom: Dict[str, int] = {}
    for s in man["shards"]:
        dom[s["domain"]] = dom.get(s["domain"], 0) + s["tokens"]
    man["domains"] = dom
    if extra:
        man.update(extra)
    with open(path + ".tmp", "w") as f:
        json.dump(man, f, indent=1)
    os.replace(path + ".tmp", path)


# Parallele Tokenisierung (Prozesse; jeder Prozess lädt den Tokenizer einmal)
_TOK = None


def _init_worker(tok_path: str) -> None:
    global _TOK
    from .tokenizer import Tokenizer
    _TOK = Tokenizer.load(tok_path)


def _encode_docs(texts: List[str]) -> List[np.ndarray]:
    eot = _TOK.eot_id
    out = []
    for t in texts:
        ids = _TOK.encode(t)
        ids.append(eot)
        out.append(np.asarray(ids, dtype=np.uint16))
    return out


def _encode_safe(texts: List[str], curated: bool = False) -> Tuple[List[np.ndarray], int]:
    """Wie ``_encode_docs``, aber ohne Dokumente, die kern.safety verwirft. Rückgabe (Arrays, Zahl verworfen)."""
    from .safety import unsafe_reason
    keep = [t for t in texts if unsafe_reason(t, curated=curated) is None]
    return _encode_docs(keep), len(texts) - len(keep)


def tokenize_source(tok_path: str, repo: str, files: Sequence[str], column: str, out_dir: str, name: str,
                    domain: str, token_budget: int, workers: int = 4, log_every_s: float = 60,
                    text_filter=None, shard_tokens: int = 250_000_000) -> List[Dict]:
    """Lädt Parquet-Dateien nacheinander, tokenisiert parallel und schreibt Shards,
    bis `token_budget` Token erreicht sind. Dokumente, die kern.safety verwirft, fallen weg."""
    import multiprocessing as mp
    w = ShardWriter(out_dir, name, domain, shard_tokens)
    t0 = time.time()
    last = t0
    ctx = mp.get_context("fork")
    with ctx.Pool(workers, initializer=_init_worker, initargs=(tok_path,)) as pool:
        for fi, f in enumerate(files):
            texts = [t for t in iter_parquet_texts(repo, f, column) if (text_filter is None or text_filter(t))]
            chunks = [texts[i:i + 256] for i in range(0, len(texts), 256)]
            for arrs, _ in pool.imap(_encode_safe, chunks, chunksize=4):
                for a in arrs:
                    w.add(a)
                if w.total >= token_budget:
                    break
                if time.time() - last > log_every_s:
                    last = time.time()
                    rate = w.total / (last - t0)
                    print(f"[{name}] Datei {fi + 1}/{len(files)} {w.total / 1e6:.0f}M Token, "
                          f"{rate / 1e3:.0f}k Token/s", flush=True)
            if w.total >= token_budget:
                break
    shards = w.close()
    print(f"[{name}] fertig: {w.total / 1e6:.1f}M Token in {len(shards)} Shards, "
          f"{time.time() - t0:.0f}s", flush=True)
    return shards


# ============================================================================ Laden (Vortraining)
class MixtureLoader:
    """Zieht Fenster der Länge seq_len+1 aus Domänen nach Gewichten.

    Jede Domäne hat eine eigene, zufällig permutierte Reihenfolge ihrer
    nicht überlappenden Fenster (Schrittweite seq_len). Zustand = Cursor pro
    Domäne + Epoche; damit ist das Training exakt fortsetzbar.
    """

    def __init__(self, data_dir: str, seq_len: int, weights: Dict[str, float], seed: int = 0,
                 holdout_windows: int = 64):
        with open(os.path.join(data_dir, "manifest.json")) as f:
            man = json.load(f)
        self.seq_len = seq_len
        self.seed = seed
        self.domains: Dict[str, Dict] = {}
        for s in man["shards"]:
            d = self.domains.setdefault(s["domain"], {"maps": [], "starts": []})
            mm = np.memmap(os.path.join(data_dir, s["file"]), dtype=np.uint16, mode="r")
            n_win = (mm.size - 1) // seq_len
            if n_win <= 0:
                continue
            d["maps"].append(mm)
            d["starts"].append(n_win)
        w = {k: v for k, v in weights.items() if k in self.domains and v > 0}
        if not w:
            raise ValueError(f"Keine Daten für Gewichte {weights}; vorhanden: {list(self.domains)}")
        tot = sum(w.values())
        self.weights = {k: v / tot for k, v in w.items()}
        self.holdout = holdout_windows
        for name, d in self.domains.items():
            counts = np.asarray(d["starts"], dtype=np.int64)
            d["offsets"] = np.concatenate([[0], np.cumsum(counts)])
            d["n"] = int(d["offsets"][-1])
            d["epoch"] = 0
            d["cursor"] = 0
            d["perm"] = None
        self._names = sorted(self.weights)
        self._probs = np.asarray([self.weights[k] for k in self._names])
        self.step = 0

    # Fenster-Index -> Token
    def _window(self, d: Dict, widx: int) -> np.ndarray:
        si = int(np.searchsorted(d["offsets"], widx, side="right") - 1)
        local = widx - int(d["offsets"][si])
        mm = d["maps"][si]
        s = local * self.seq_len
        return np.asarray(mm[s: s + self.seq_len + 1], dtype=np.int32)

    def _perm(self, name: str, d: Dict) -> np.ndarray:
        if d["perm"] is None:
            rng = np.random.default_rng([self.seed, zlib.crc32(name.encode()), d["epoch"]])
            # Die letzten `holdout` Fenster jeder Domäne bleiben für die Validierung reserviert.
            n_train = max(1, d["n"] - self.holdout)
            d["perm"] = rng.permutation(n_train)
        return d["perm"]

    def next_batch(self, n_seqs: int) -> np.ndarray:
        rng = np.random.default_rng([self.seed, 7, self.step])
        choice = rng.choice(len(self._names), size=n_seqs, p=self._probs)
        out = np.empty((n_seqs, self.seq_len + 1), dtype=np.int32)
        for i, c in enumerate(choice):
            name = self._names[c]
            d = self.domains[name]
            perm = self._perm(name, d)
            if d["cursor"] >= perm.size:
                d["epoch"] += 1
                d["cursor"] = 0
                d["perm"] = None
                perm = self._perm(name, d)
            out[i] = self._window(d, int(perm[d["cursor"]]))
            d["cursor"] += 1
        self.step += 1
        return out

    def val_batches(self, n_seqs: int) -> Dict[str, np.ndarray]:
        """Feste Validierungsfenster je Domäne (die reservierten letzten Fenster)."""
        out = {}
        for name, d in self.domains.items():
            k = min(n_seqs, self.holdout, d["n"])
            if k <= 0:
                continue
            idx = range(d["n"] - k, d["n"])
            out[name] = np.stack([self._window(d, i) for i in idx])
        return out

    def state_dict(self) -> Dict:
        return {"step": self.step, "seed": self.seed, "weights": self.weights,
                "domains": {k: {"epoch": d["epoch"], "cursor": d["cursor"]} for k, d in self.domains.items()}}

    def load_state_dict(self, st: Dict) -> None:
        self.step = int(st["step"])
        for k, v in st.get("domains", {}).items():
            if k in self.domains:
                self.domains[k]["epoch"] = int(v["epoch"])
                self.domains[k]["cursor"] = int(v["cursor"])
                self.domains[k]["perm"] = None

    def set_weights(self, weights: Dict[str, float]) -> None:
        w = {k: v for k, v in weights.items() if k in self.domains and v > 0}
        tot = sum(w.values())
        self.weights = {k: v / tot for k, v in w.items()}
        self._names = sorted(self.weights)
        self._probs = np.asarray([self.weights[k] for k in self._names])


# ============================================================================ Laden (SFT)
class RowLoader:
    """Liest `rows.bin` (int32 [N, T+1]) und `mask.bin` (uint8 [N, T+1]) in
    gemischter Reihenfolge; mehrere Epochen möglich."""

    def __init__(self, data_dir: str, seed: int = 0):
        with open(os.path.join(data_dir, "rows.json")) as f:
            meta = json.load(f)
        self.T1 = int(meta["row_len"])
        self.n = int(meta["rows"])
        self.n_val = int(meta.get("val_rows", 0))
        self.rows = np.memmap(os.path.join(data_dir, "rows.bin"), dtype=np.int32, mode="r", shape=(self.n, self.T1))
        self.mask = np.memmap(os.path.join(data_dir, "mask.bin"), dtype=np.uint8, mode="r", shape=(self.n, self.T1))
        self.seed = seed
        self.epoch = 0
        self.cursor = 0
        self.step = 0
        self._perm = None

    def _p(self):
        if self._perm is None:
            rng = np.random.default_rng([self.seed, self.epoch])
            self._perm = rng.permutation(self.n - self.n_val)
        return self._perm

    def next_batch(self, n_seqs: int) -> Tuple[np.ndarray, np.ndarray]:
        idx = []
        for _ in range(n_seqs):
            p = self._p()
            if self.cursor >= p.size:
                self.epoch += 1
                self.cursor = 0
                self._perm = None
                p = self._p()
            idx.append(int(p[self.cursor]))
            self.cursor += 1
        self.step += 1
        idx_sorted = np.asarray(idx)
        return np.asarray(self.rows[idx_sorted]), np.asarray(self.mask[idx_sorted])

    def val_batch(self) -> Optional[Tuple[np.ndarray, np.ndarray]]:
        if self.n_val <= 0:
            return None
        sl = slice(self.n - self.n_val, self.n)
        return np.asarray(self.rows[sl]), np.asarray(self.mask[sl])

    def state_dict(self) -> Dict:
        return {"epoch": self.epoch, "cursor": self.cursor, "step": self.step, "seed": self.seed}

    def load_state_dict(self, st: Dict) -> None:
        self.epoch, self.cursor, self.step = int(st["epoch"]), int(st["cursor"]), int(st["step"])
        self._perm = None


def pack_conversations(examples: Iterable[Tuple[List[int], List[int]]], row_len: int, pad_id: int,
                       out_dir: str, val_frac: float = 0.01, seed: int = 0) -> Dict:
    """Packt (ids, mask)-Beispiele dicht in Zeilen der Länge row_len (= seq_len+1).

    Ein Beispiel wird nie über zwei Zeilen verteilt; zu lange Beispiele werden
    am Ende abgeschnitten. Restplatz = pad (Maske 0).
    """
    os.makedirs(out_dir, exist_ok=True)
    rows: List[np.ndarray] = []
    masks: List[np.ndarray] = []
    cur_i: List[int] = []
    cur_m: List[int] = []

    def emit():
        if not cur_i:
            return
        r = np.full(row_len, pad_id, dtype=np.int32)
        m = np.zeros(row_len, dtype=np.uint8)
        r[:len(cur_i)] = cur_i
        m[:len(cur_m)] = cur_m
        rows.append(r)
        masks.append(m)

    n_ex = 0
    for ids, mask in examples:
        if len(ids) > row_len:
            ids, mask = ids[:row_len], mask[:row_len]
        if sum(mask) == 0:
            continue
        if len(cur_i) + len(ids) > row_len:
            emit()
            cur_i, cur_m = [], []
        cur_i += ids
        cur_m += mask
        n_ex += 1
    emit()
    rng = random.Random(seed)
    order = list(range(len(rows)))
    rng.shuffle(order)
    rows = [rows[i] for i in order]
    masks = [masks[i] for i in order]
    n_val = max(1, int(len(rows) * val_frac)) if len(rows) > 20 else 0
    np.stack(rows).astype(np.int32).tofile(os.path.join(out_dir, "rows.bin"))
    np.stack(masks).astype(np.uint8).tofile(os.path.join(out_dir, "mask.bin"))
    # Maske verschieben: Maske gehört zum Ziel-Token. Wir speichern sie
    # bezogen auf die Position des Tokens; train.py nutzt mask[:, 1:].
    meta = {"rows": len(rows), "row_len": row_len, "val_rows": n_val, "examples": n_ex}
    with open(os.path.join(out_dir, "rows.json"), "w") as f:
        json.dump(meta, f)
    return meta
