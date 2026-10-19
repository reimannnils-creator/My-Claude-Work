"""Datenzugriff für das STT-Training: Memmap, Bucket-Batches, Hintergrund-Prefetch.

Layout (ARCHITEKTUR.md §6): ``stt/{train,dev,test}.jsonl`` mit ``{id, text, speaker, n_frames, offset}``
(``offset`` = Zeilenindex in ``fbank.u8``), ``fbank.u8`` (uint8 [Σ n_frames, 80]), ``meta.json``, ``bpe_*.json``.

Design:
* Längensortierte Batches mit Frame-Budget (``B * max_len <= max_frames``), Batch-Reihenfolge pro Epoche
  gemischt; die Sortierung wird leicht verrauscht (``sort_jitter``), damit Batches pro Epoche variieren.
* Vollständig deterministisch: Plan und Augmentierung hängen nur von (seed, epoche, batch_idx) ab ->
  exakt resume-fähig über (epoche, batch_idx).
* Ein Hintergrund-Thread bereitet Batches vor (Dequantisierung/Normalisierung/Augment in NumPy).
"""
from __future__ import annotations

import json
import queue
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Iterator

import numpy as np
import torch

from stimme.stt.augment import AugmentConfig, maybe_tempo, spec_augment

N_MELS = 80


# ----------------------------------------------------------------------------------------------
# Tokenizer
# ----------------------------------------------------------------------------------------------
class CharTokenizer:
    """Einfacher Zeichen-Tokenizer (Blank=0) für Tests und als Notnagel ohne BPE-Datei."""

    CHARS = " abcdefghijklmnopqrstuvwxyzäöüß"

    def __init__(self, chars: str | None = None):
        self.chars = chars or self.CHARS
        self._idx = {c: i + 1 for i, c in enumerate(self.chars)}

    @property
    def vocab_size(self) -> int:
        return len(self.chars) + 1

    def encode(self, text: str) -> list[int]:
        return [self._idx[c] for c in text if c in self._idx]

    def decode(self, ids) -> str:
        return "".join(self.chars[i - 1] for i in ids if 0 < i <= len(self.chars))

    def save(self, path) -> None:
        Path(path).write_text(json.dumps({"type": "stt-testchar", "chars": self.chars}, ensure_ascii=False))

    @classmethod
    def load(cls, path) -> "CharTokenizer":
        return cls(json.loads(Path(path).read_text())["chars"])


def load_tokenizer(path):
    """Lädt BPE (``stimme.text.bpe.BPETokenizer``) oder Zeichen-Tokenizer anhand des Dateiinhalts."""
    path = Path(path)
    try:
        head = json.loads(path.read_text())
    except Exception:
        head = {}
    if isinstance(head, dict) and head.get("type") == "stt-testchar":
        return CharTokenizer.load(path)
    from stimme.text.bpe import BPETokenizer

    return BPETokenizer.load(str(path))


def tokenizer_vocab_size(tok) -> int:
    for attr in ("vocab_size", "n_vocab", "size"):
        v = getattr(tok, attr, None)
        if isinstance(v, int):
            return v
        if callable(v):
            return int(v())
    return len(tok)


# ----------------------------------------------------------------------------------------------
# Meta
# ----------------------------------------------------------------------------------------------
@dataclass
class FeatMeta:
    mean: np.ndarray
    std: np.ndarray
    q_min: float
    q_step: float
    raw: dict


def _first(d: dict, keys, default=None):
    for k in keys:
        if k in d:
            return d[k]
    return default


def load_feat_meta(data_dir) -> FeatMeta:
    """Liest ``meta.json`` des Daten-Agenten (tolerant gegenüber Schlüsselnamen)."""
    meta = json.loads((Path(data_dir) / "meta.json").read_text())
    quant = meta.get("quant") or meta.get("quantization") or {}
    q_min = float(_first(quant, ["q_min"], _first(meta, ["q_min"], -14.0)))
    q_step = float(_first(quant, ["q_step"], _first(meta, ["q_step"], 0.1)))
    feats = meta.get("features") or meta.get("stats") or {}
    mean = _first(meta, ["feat_mean", "mean", "fbank_mean"], _first(feats, ["mean", "feat_mean"]))
    std = _first(meta, ["feat_std", "std", "fbank_std"], _first(feats, ["std", "feat_std"]))
    if mean is None or std is None:
        raise KeyError(f"meta.json ohne Mittelwert/Std: Schlüssel {sorted(meta)}")
    return FeatMeta(np.asarray(mean, np.float32), np.maximum(np.asarray(std, np.float32), 1e-3), q_min, q_step, meta)


# ----------------------------------------------------------------------------------------------
# Korpus
# ----------------------------------------------------------------------------------------------
def _n_repeats(ids: list[int]) -> int:
    return sum(1 for a, b in zip(ids, ids[1:]) if a == b)


def _out_len(n: int, strides: list[int]) -> int:
    for s in strides:
        n = (n - 1) // s + 1
    return n


class STTCorpus:
    """Ein Split (train/dev/test) mit Memmap-Zugriff und vortokenisierten Zielen."""

    def __init__(
        self,
        data_dir,
        split: str,
        tokenizer,
        strides: list[int],
        min_frames: int = 50,
        max_frames: int = 3000,
        limit: int = 0,
        meta: FeatMeta | None = None,
    ):
        self.dir = Path(data_dir)
        self.split = split
        self.meta = meta or load_feat_meta(self.dir)
        self.fbank = np.memmap(self.dir / "fbank.u8", dtype=np.uint8, mode="r").reshape(-1, N_MELS)
        recs = [json.loads(line) for line in open(self.dir / f"{split}.jsonl", encoding="utf-8") if line.strip()]
        if limit:
            recs = recs[:limit]
        keep_n, drop = 0, {"short": 0, "long": 0, "ctc_infeasible": 0, "empty": 0}
        ids_l, nf, off, spk, uid, txt, need_l = [], [], [], [], [], [], []
        for r in recs:
            n = int(r["n_frames"])
            if n < min_frames:
                drop["short"] += 1
                continue
            if n > max_frames:
                drop["long"] += 1
                continue
            ids = tokenizer.encode(r["text"])
            if not ids:
                drop["empty"] += 1
                continue
            need = len(ids) + _n_repeats(ids)
            if _out_len(n, strides) < need:
                drop["ctc_infeasible"] += 1
                continue
            ids_l.append(np.asarray(ids, np.int32))
            need_l.append(need)
            nf.append(n), off.append(int(r["offset"])), spk.append(str(r.get("speaker", ""))), uid.append(r["id"]), txt.append(r["text"])
            keep_n += 1
        self.drop = drop
        self.ids, self.text, self.speaker, self.uid = ids_l, txt, spk, uid
        self.need, self.strides = need_l, list(strides)
        self.n_frames = np.asarray(nf, np.int64)
        self.offset = np.asarray(off, np.int64)
        self.n = len(self.ids)
        self.hours = float(self.n_frames.sum()) / 100 / 3600
        # Affine Dequantisierung + Normalisierung in einem Schritt: x = q * a + b
        self._a = (self.meta.q_step / self.meta.std).astype(np.float32)
        self._b = ((self.meta.q_min - self.meta.mean) / self.meta.std).astype(np.float32)

    def features(self, i: int) -> np.ndarray:
        """Normalisierte Merkmale [T,80] (float32, frische Kopie)."""
        o, n = int(self.offset[i]), int(self.n_frames[i])
        x = self.fbank[o:o + n].astype(np.float32)
        x *= self._a
        x += self._b
        return x


# ----------------------------------------------------------------------------------------------
# Batching
# ----------------------------------------------------------------------------------------------
def make_plan(n_frames: np.ndarray, max_frames: int, rng: np.random.Generator | None, jitter: float = 0.1,
              max_utts: int = 0, shuffle: bool = True) -> list[np.ndarray]:
    """Längensortierte Batches (Frame-Budget inkl. Padding); mit ``rng`` verrauscht+gemischt."""
    idx = np.arange(len(n_frames))
    key = n_frames.astype(np.float64)
    if rng is not None and jitter > 0:
        key = key * (1.0 + rng.uniform(-jitter, jitter, size=len(key)))
    order = idx[np.argsort(key, kind="stable")]
    batches, cur, cur_max = [], [], 0
    for i in order:
        L = int(n_frames[i])
        new_max = max(cur_max, L)
        if cur and (new_max * (len(cur) + 1) > max_frames or (max_utts and len(cur) >= max_utts)):
            batches.append(np.asarray(cur))
            cur, new_max = [], L
        cur.append(i)
        cur_max = new_max
    if cur:
        batches.append(np.asarray(cur))
    if shuffle and rng is not None:
        perm = rng.permutation(len(batches))
        batches = [batches[j] for j in perm]
    return batches


def collate(corpus: STTCorpus, indices, aug: AugmentConfig | None, rng: np.random.Generator | None,
            pad_to: int = 8) -> dict:
    feats = []
    for i in indices:
        x = corpus.features(int(i))
        if aug is not None and rng is not None:
            x2 = maybe_tempo(x, rng, aug)
            if x2 is not x and _out_len(x2.shape[0], corpus.strides) >= corpus.need[int(i)]:
                x = x2  # nur strecken, wenn CTC danach noch machbar bleibt
            spec_augment(x, rng, aug)
        feats.append(x)
    lens = np.asarray([f.shape[0] for f in feats], np.int64)
    T = int(lens.max())
    T = ((T + pad_to - 1) // pad_to) * pad_to
    out = np.zeros((len(feats), T, N_MELS), np.float32)
    for b, f in enumerate(feats):
        out[b, :f.shape[0]] = f
    ys = [corpus.ids[int(i)] for i in indices]
    return {
        "x": torch.from_numpy(out),
        "x_len": torch.from_numpy(lens),
        "y": torch.from_numpy(np.concatenate(ys).astype(np.int64)),
        "y_len": torch.tensor([len(y) for y in ys], dtype=torch.long),
        "idx": np.asarray(indices),
    }


class TrainLoader:
    """Unendlicher Batch-Strom ab (epoche, batch_idx) mit Hintergrund-Thread.

    Iteration liefert ``(epoch, batch_idx, batch)``; ``pos_after`` des letzten gelieferten Batches ist die
    Resume-Position.
    """

    def __init__(self, corpus: STTCorpus, max_frames: int, seed: int, epoch: int = 0, batch_idx: int = 0,
                 aug: AugmentConfig | None = None, jitter: float = 0.1, pad_to: int = 8, prefetch: int = 4,
                 max_utts: int = 0):
        self.c, self.max_frames, self.seed = corpus, max_frames, seed
        self.aug, self.jitter, self.pad_to, self.max_utts = aug, jitter, pad_to, max_utts
        self.epoch, self.batch_idx = epoch, batch_idx
        self._plan_cache: dict[int, list[np.ndarray]] = {}
        self._nb: dict[int, int] = {}
        self.q: queue.Queue = queue.Queue(maxsize=max(1, prefetch))
        self._stop = threading.Event()
        self._err: BaseException | None = None
        self._thread = threading.Thread(target=self._run, daemon=True, name="stt-loader")
        self._started = False

    def plan(self, epoch: int) -> list[np.ndarray]:
        if epoch not in self._plan_cache:
            self._plan_cache = {epoch: make_plan(
                self.c.n_frames, self.max_frames, np.random.default_rng([self.seed, epoch]), self.jitter, self.max_utts)}
        return self._plan_cache[epoch]

    def batches_per_epoch(self, epoch: int = 0) -> int:
        """Batch-Anzahl der Epoche (eigener Memo, stört den Plan-Cache des Daten-Threads nicht)."""
        if epoch not in self._nb:
            self._nb[epoch] = len(make_plan(
                self.c.n_frames, self.max_frames, np.random.default_rng([self.seed, epoch]), self.jitter, self.max_utts))
        return self._nb[epoch]

    def _run(self):
        try:
            ep, bi = self.epoch, self.batch_idx
            while not self._stop.is_set():
                plan = self.plan(ep)
                if bi >= len(plan):
                    ep, bi = ep + 1, 0
                    continue
                rng = np.random.default_rng([self.seed, 7919, ep, bi])
                batch = collate(self.c, plan[bi], self.aug, rng, self.pad_to)
                item = (ep, bi, batch, (ep, bi + 1) if bi + 1 < len(plan) else (ep + 1, 0))
                while not self._stop.is_set():
                    try:
                        self.q.put(item, timeout=0.5)
                        break
                    except queue.Full:
                        pass
                bi += 1
        except BaseException as e:  # noqa: BLE001 - an den Hauptthread weiterreichen
            self._err = e
            self.q.put(None)

    def __iter__(self) -> Iterator[tuple[int, int, dict, tuple[int, int]]]:
        if not self._started:
            self._thread.start()
            self._started = True
        while True:
            item = self.q.get()
            if item is None:
                raise RuntimeError("Daten-Thread abgebrochen") from self._err
            yield item

    def close(self):
        self._stop.set()
        try:
            while True:
                self.q.get_nowait()
        except queue.Empty:
            pass


def dev_subset(corpus: STTCorpus, n: int = 200, seed: int = 0) -> np.ndarray:
    """Feste, deterministische Teilmenge (Permutation mit Seed 0)."""
    perm = np.random.default_rng(seed).permutation(corpus.n)
    return np.sort(perm[:n])


def eval_batches(corpus: STTCorpus, indices: np.ndarray, max_frames: int = 40000, pad_to: int = 8) -> list[dict]:
    """Vorab collatete Eval-Batches (ohne Augmentierung), längensortiert."""
    sub = corpus.n_frames[indices]
    plan = make_plan(sub, max_frames, None, shuffle=False)
    return [collate(corpus, indices[p], None, None, pad_to) for p in plan]


# ----------------------------------------------------------------------------------------------
# Synthetische Daten (Tests/Smoke): lernbar, klein
# ----------------------------------------------------------------------------------------------
def write_synthetic_corpus(out_dir, n_train: int = 64, n_dev: int = 16, n_test: int = 16, seed: int = 0,
                           min_chars: int = 6, max_chars: int = 14, dur: tuple[int, int] = (5, 8)) -> Path:
    """Schreibt ein Mini-Korpus im Echtformat; jedes Zeichen hat ein festes Spektralmuster."""
    from stimme.audio.stt_features import Q_MIN, Q_STEP

    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(seed)
    tok = CharTokenizer()
    tok.save(out / "bpe.json")
    tmpl = rng.normal(0, 1.5, size=(tok.vocab_size, N_MELS)).astype(np.float32)
    alphabet = "abcdefghij klmnop"
    chunks, rows, off = [], {"train": [], "dev": [], "test": []}, 0
    sizes = {"train": n_train, "dev": n_dev, "test": n_test}
    for split, n in sizes.items():
        for k in range(n):
            L = int(rng.integers(min_chars, max_chars + 1))
            text = " ".join("".join(rng.choice(list(alphabet.replace(" ", "")), size=int(rng.integers(2, 5)))) for _ in range(max(1, L // 4)))
            ids = tok.encode(text)
            frames = []
            for i in ids:
                d = int(rng.integers(dur[0], dur[1] + 1))
                frames.append(np.repeat(tmpl[i][None], d, axis=0) + rng.normal(0, 0.3, size=(d, N_MELS)))
                frames.append(rng.normal(0, 0.2, size=(2, N_MELS)))  # kurze Pause
            x = np.concatenate(frames).astype(np.float32) - 5.0
            q = np.clip(np.rint((x - Q_MIN) / Q_STEP), 0, 255).astype(np.uint8)
            chunks.append(q)
            rows[split].append({"id": f"{split}{k}", "text": text, "speaker": f"s{k % 4}", "n_frames": int(q.shape[0]), "offset": off})
            off += q.shape[0]
    allq = np.concatenate(chunks)
    allq.tofile(out / "fbank.u8")
    for split, r in rows.items():
        with open(out / f"{split}.jsonl", "w", encoding="utf-8") as f:
            for rec in r:
                f.write(json.dumps(rec, ensure_ascii=False) + "\n")
    xf = allq.astype(np.float32) * Q_STEP + Q_MIN
    (out / "meta.json").write_text(json.dumps({
        "feat_mean": xf.mean(0).tolist(), "feat_std": xf.std(0).tolist(), "q_min": Q_MIN, "q_step": Q_STEP, "synthetic": True}))
    return out
