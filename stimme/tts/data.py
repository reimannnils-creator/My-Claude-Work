"""Daten für das TTS-Akustikmodell: Manifest + Mel/F0/Energie-Memmaps + Dauern + gecachte Phonem-IDs.

Eingabeformate (ARCHITEKTUR §5b/§6, ``$STIMME_DATA/tts``):

* ``manifest.jsonl``  ``{id, text, split, n_frames, mel_offset, ...}``; ``mel.f16`` ``[Σ n_frames, 80]``,
  ``f0.f16`` (Hz, 0 = stimmlos) und ``energy.f16`` (linear, L2-Norm des Betragsspektrums) ``[Σ n_frames]``.
* ``dur.u16`` + ``dur_index.jsonl`` ``{id, offset, n}``: Dauern in Frames je ``wrap_ids(text_to_ids(text))``-Symbol.
* ``ids.jsonl`` (von hier erzeugter Cache): ``{id, ids}`` mit **bereits gewrappten** IDs; ``ids_meta.json`` hält Symbol-Prüfsumme.

Normierung (``Norm``): Mel je Band z-normiert (aus ``meta.json``), Pitch = ln(F0) z-normiert über stimmhafte Train-Frames
(stimmlos = 0 + Flag), Energie = ln(1+E) z-normiert. Alles wird im Checkpoint-``meta`` mitgeführt.
"""
from __future__ import annotations

import hashlib
import json
import queue
import threading
from dataclasses import asdict, dataclass, field
from pathlib import Path

import numpy as np
import torch

from stimme import config as C

N_MELS = C.TTS.n_mels
F0_VOICED_MIN = 1.0  # Hz; darunter = stimmlos


def tts_dir(data_dir: str | Path | None = None) -> Path:
    return Path(data_dir) if data_dir is not None else C.TTS_DATA


# --------------------------------------------------------------------------------------------------
# Normierung
# --------------------------------------------------------------------------------------------------
@dataclass
class Norm:
    mel_mean: list[float]
    mel_std: list[float]
    f0_mean: float  # über ln(F0[Hz]) stimmhafter Frames
    f0_std: float
    energy_mean: float  # über ln(1+E)
    energy_std: float

    def to_meta(self) -> dict:
        return asdict(self)

    @staticmethod
    def from_meta(meta: dict) -> "Norm":
        return Norm(**{k: meta[k] for k in ("mel_mean", "mel_std", "f0_mean", "f0_std", "energy_mean", "energy_std")})

    @property
    def mel_mean_np(self) -> np.ndarray:
        return np.asarray(self.mel_mean, dtype=np.float32)

    @property
    def mel_std_np(self) -> np.ndarray:
        return np.asarray(self.mel_std, dtype=np.float32)


def f0_to_norm(f0_hz: np.ndarray, norm: Norm) -> tuple[np.ndarray, np.ndarray]:
    """Hz -> (z-normierter ln-F0, 0 wenn stimmlos; stimmhaft-Flag als float32)."""
    f0 = np.asarray(f0_hz, dtype=np.float32)
    voiced = f0 > F0_VOICED_MIN
    z = (np.log(np.maximum(f0, F0_VOICED_MIN)) - norm.f0_mean) / norm.f0_std
    return np.where(voiced, z, 0.0).astype(np.float32), voiced.astype(np.float32)


def energy_to_norm(e: np.ndarray, norm: Norm) -> np.ndarray:
    return ((np.log1p(np.asarray(e, dtype=np.float32)) - norm.energy_mean) / norm.energy_std).astype(np.float32)


def f0_from_norm(z: np.ndarray, norm: Norm) -> np.ndarray:
    return np.exp(np.asarray(z) * norm.f0_std + norm.f0_mean)


# --------------------------------------------------------------------------------------------------
# Phonem-IDs (Cache)
# --------------------------------------------------------------------------------------------------
def _symbols_sha1() -> str:
    try:
        from stimme.text import phonemes

        return phonemes.SYMBOLS_SHA1
    except Exception:  # noqa: BLE001
        return "unknown"


def _frontend_hash() -> str:
    """Prüfsumme des Text-Frontends (Quellen + Lexika): ändert sich g2p/normalize, wird der ID-Cache neu gebaut."""
    h = hashlib.sha1()
    try:
        import stimme.text as txt

        base = Path(txt.__file__).parent
        for f in sorted(list(base.glob("*.py")) + list((base / "data").glob("*"))):
            if f.is_file() and f.name not in ("stt_norm.py", "bpe.py"):
                h.update(f.name.encode())
                h.update(f.read_bytes())
    except Exception:  # noqa: BLE001
        return "unknown"
    return h.hexdigest()


def _text_hash(rows: list[dict]) -> str:
    h = hashlib.sha1()
    h.update(_frontend_hash().encode())
    for r in rows:
        h.update(r["id"].encode())
        h.update(b"\0")
        h.update(r["text"].encode())
        h.update(b"\n")
    return h.hexdigest()


def read_manifest(data_dir: str | Path | None = None) -> list[dict]:
    p = tts_dir(data_dir) / "manifest.jsonl"
    if not p.is_file():
        raise FileNotFoundError(f"Manifest fehlt: {p} (Daten-Agent 'Audio+TTS-Daten' muss zuerst laufen).")
    with open(p, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def build_ids_cache(data_dir: str | Path | None = None, force: bool = False) -> dict[str, np.ndarray]:
    """Liest ``ids.jsonl`` oder erzeugt sie (Text -> normalize -> g2p -> IDs -> ``wrap_ids``) und gibt ``{id: int16-Array}`` zurück."""
    d = tts_dir(data_dir)
    p, pm = d / "ids.jsonl", d / "ids_meta.json"
    rows = read_manifest(d)
    th, sha = _text_hash(rows), _symbols_sha1()
    if not force and p.is_file() and pm.is_file():
        meta = json.loads(pm.read_text())
        if meta.get("source") == "toy" or (meta.get("text_hash") == th and meta.get("symbols_sha1") == sha):
            with open(p, encoding="utf-8") as f:
                return {r["id"]: np.asarray(r["ids"], dtype=np.int16) for r in map(json.loads, f)}
    try:
        from stimme.text.g2p import text_to_ids
        from stimme.tts.aligner import wrap_ids
    except Exception as e:  # noqa: BLE001
        raise RuntimeError(f"ids.jsonl fehlt/veraltet und stimme.text.g2p ist nicht importierbar: {e}") from e
    out: dict[str, np.ndarray] = {}
    tmp = p.with_suffix(".jsonl.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        for r in rows:
            ids = wrap_ids(text_to_ids(r["text"]))
            out[r["id"]] = np.asarray(ids, dtype=np.int16)
            f.write(json.dumps({"id": r["id"], "ids": ids}) + "\n")
    tmp.replace(p)
    from stimme.text.phonemes import N_SYMBOLS

    pm.write_text(json.dumps({"text_hash": th, "symbols_sha1": sha, "n_symbols": N_SYMBOLS, "n_utts": len(rows)}))
    return out


# --------------------------------------------------------------------------------------------------
# Korpus
# --------------------------------------------------------------------------------------------------
@dataclass
class Item:
    id: str
    split: str
    n_frames: int
    mel_offset: int
    ids: np.ndarray  # int16, gewrappt
    dur_offset: int
    text: str = ""


@dataclass
class Corpus:
    data_dir: Path
    items: list[Item]
    mel: np.ndarray
    f0: np.ndarray
    energy: np.ndarray
    dur: np.ndarray
    norm: Norm
    meta: dict = field(default_factory=dict)
    report: dict = field(default_factory=dict)

    def split(self, name: str) -> list[int]:
        return [i for i, it in enumerate(self.items) if it.split == name]

    def n_symbols_hint(self) -> int:
        return int(max(int(it.ids.max()) for it in self.items)) + 1

    def collate(self, idx: list[int]) -> dict[str, torch.Tensor]:
        its = [self.items[i] for i in idx]
        b = len(its)
        t = max(it.n_frames for it in its)
        n = max(len(it.ids) for it in its)
        nm = self.norm
        mel = np.zeros((b, t, N_MELS), np.float32)
        f0 = np.zeros((b, t), np.float32)
        voiced = np.zeros((b, t), np.float32)
        energy = np.zeros((b, t), np.float32)
        ids = np.zeros((b, n), np.int64)
        dur = np.zeros((b, n), np.int64)
        mel_len = np.zeros(b, np.int64)
        ids_len = np.zeros(b, np.int64)
        mm, ms = nm.mel_mean_np, nm.mel_std_np
        for i, it in enumerate(its):
            o, nf, ln = it.mel_offset, it.n_frames, len(it.ids)
            mel[i, :nf] = (self.mel[o:o + nf].astype(np.float32) - mm) / ms
            f0[i, :nf], voiced[i, :nf] = f0_to_norm(self.f0[o:o + nf], nm)
            energy[i, :nf] = energy_to_norm(self.energy[o:o + nf], nm)
            ids[i, :ln] = it.ids
            dur[i, :ln] = self.dur[it.dur_offset:it.dur_offset + ln]
            mel_len[i], ids_len[i] = nf, ln
        return {k: torch.from_numpy(v) for k, v in dict(mel=mel, mel_len=mel_len, f0=f0, voiced=voiced, energy=energy,
                                                          ids=ids, ids_len=ids_len, dur=dur).items()}

    def raw_item(self, i: int) -> dict:
        """Rohdaten einer Äußerung (Mel roh, F0 Hz, Energie linear, Dauern) für Evaluation."""
        it = self.items[i]
        o, nf, ln = it.mel_offset, it.n_frames, len(it.ids)
        return dict(id=it.id, text=it.text, ids=it.ids.astype(np.int64), mel=self.mel[o:o + nf].astype(np.float32),
                    f0=self.f0[o:o + nf].astype(np.float32), energy=self.energy[o:o + nf].astype(np.float32),
                    dur=self.dur[it.dur_offset:it.dur_offset + ln].astype(np.int64))


def _memmap(path: Path, dtype, shape=None):
    if not path.is_file():
        raise FileNotFoundError(f"Datei fehlt: {path}")
    mm = np.memmap(path, dtype=dtype, mode="r")
    return mm.reshape(shape) if shape else mm


def compute_norm(d: Path, items: list[Item], mel: np.ndarray, f0: np.ndarray, energy: np.ndarray, meta: dict) -> Norm:
    """Normierungsstatistik über die Train-Frames (Mel aus ``meta.json``, sonst berechnet); gecacht in ``am_stats.json``."""
    cache = d / "am_stats.json"
    train = [it for it in items if it.split == "train"]
    stamp = "".join(str((d / n).stat().st_mtime_ns) for n in ("f0.f16", "energy.f16", "meta.json") if (d / n).is_file())
    key = f"{len(train)}:{sum(it.n_frames for it in train)}:{f0.shape[0]}:{stamp}"
    if cache.is_file():
        c = json.loads(cache.read_text())
        if c.get("key") == key:
            return Norm.from_meta(c)
    f_all, e_all, m_s, m_ss, cnt = [], [], 0.0, 0.0, 0
    for it in train:
        o, n = it.mel_offset, it.n_frames
        f = np.asarray(f0[o:o + n], dtype=np.float32)
        f_all.append(np.log(f[f > F0_VOICED_MIN]))
        e_all.append(np.log1p(np.asarray(energy[o:o + n], dtype=np.float32)))
    f_cat, e_cat = np.concatenate(f_all), np.concatenate(e_all)
    if "mel_mean" in meta and "mel_std" in meta and len(meta["mel_mean"]) == N_MELS:
        mean, std = list(map(float, meta["mel_mean"])), list(map(float, meta["mel_std"]))
    else:
        s1, s2, cnt = np.zeros(N_MELS), np.zeros(N_MELS), 0
        for it in train:
            x = np.asarray(mel[it.mel_offset:it.mel_offset + it.n_frames], dtype=np.float64)
            s1 += x.sum(0)
            s2 += (x * x).sum(0)
            cnt += len(x)
        mu = s1 / cnt
        mean, std = mu.tolist(), np.sqrt(np.maximum(s2 / cnt - mu * mu, 1e-6)).tolist()
    nm = Norm(mean, std, float(f_cat.mean()), float(f_cat.std()), float(e_cat.mean()), float(e_cat.std()))
    try:
        cache.write_text(json.dumps(dict(nm.to_meta(), key=key)))
    except OSError:
        pass
    return nm


def load_corpus(
    data_dir: str | Path | None = None,
    min_frames: int = 24,
    max_frames: int = 1100,
    max_tokens: int = 400,
    require_ok: bool = True,
    verbose: bool = True,
) -> Corpus:
    """Lädt alle Äußerungen mit gültigen Dauern. Verworfenes wird gezählt und im ``report`` benannt (nie stillschweigend)."""
    d = tts_dir(data_dir)
    rows = read_manifest(d)
    meta = json.loads((d / "meta.json").read_text()) if (d / "meta.json").is_file() else {}
    ids_map = build_ids_cache(d)
    mel = _memmap(d / "mel.f16", np.float16).reshape(-1, N_MELS)
    f0 = _memmap(d / "f0.f16", np.float16)
    energy = _memmap(d / "energy.f16", np.float16)
    dur = _memmap(d / "dur.u16", np.uint16)
    didx = {}
    with open(d / "dur_index.jsonl", encoding="utf-8") as f:
        for line in f:
            if line.strip():
                r = json.loads(line)
                didx[r["id"]] = r
    drops: dict[str, int] = {}
    items: list[Item] = []
    for r in rows:
        uid = r["id"]
        why = None
        di = didx.get(uid)
        ids = ids_map.get(uid)
        if di is None:
            why = "keine_dauern"
        elif require_ok and not di.get("ok", True):
            why = "aligner_nicht_ok"
        elif ids is None or len(ids) != di["n"]:
            why = "ids_laenge_ungleich_dauern"
        elif not (min_frames <= r["n_frames"] <= max_frames):
            why = "laenge_ausserhalb"
        elif len(ids) > max_tokens:
            why = "zu_viele_symbole"
        else:
            dd = dur[di["offset"]:di["offset"] + di["n"]]
            if int(dd.sum(dtype=np.int64)) != r["n_frames"]:
                why = "dauersumme_ungleich_frames"
        if why:
            drops[why] = drops.get(why, 0) + 1
            continue
        items.append(Item(uid, r.get("split", "train"), int(r["n_frames"]), int(r["mel_offset"]), ids, int(di["offset"]),
                          r.get("text", "")))
    if not items:
        raise RuntimeError(f"Keine verwendbaren Äußerungen (verworfen: {drops})")
    norm = compute_norm(d, items, mel, f0, energy, meta)
    report = dict(n_manifest=len(rows), n_used=len(items), dropped=drops,
                  splits={s: sum(1 for it in items if it.split == s) for s in ("train", "val", "test")})
    if verbose and drops:
        print(f"[data] verworfen: {drops} (verwendet {len(items)}/{len(rows)})", flush=True)
    return Corpus(d, items, mel, f0, energy, dur, norm, meta, report)


# --------------------------------------------------------------------------------------------------
# Batches: längensortierte Buckets mit Gesamtframe-Budget, Hintergrund-Thread
# --------------------------------------------------------------------------------------------------
def plan_batches(
    lengths: np.ndarray,
    indices: list[int],
    max_frames: int,
    seed: int,
    epoch: int,
    shuffle: bool = True,
    max_utts: int = 96,
    mega: int = 600,
) -> list[list[int]]:
    """Deterministischer Batch-Plan einer Epoche. Batch-Größe: ``len * max(Länge) <= max_frames`` (Padding eingerechnet)."""
    idx = np.asarray(indices)
    if shuffle:
        rng = np.random.default_rng(seed * 1_000_003 + epoch)
        idx = idx[rng.permutation(len(idx))]
    batches: list[list[int]] = []
    for s in range(0, len(idx), mega):
        chunk = idx[s:s + mega]
        chunk = chunk[np.argsort(lengths[chunk], kind="stable")]
        cur: list[int] = []
        cur_max = 0
        for i in chunk:
            L = int(lengths[i])
            if cur and (max(cur_max, L) * (len(cur) + 1) > max_frames or len(cur) >= max_utts):
                batches.append(cur)
                cur, cur_max = [], 0
            cur.append(int(i))
            cur_max = max(cur_max, L)
        if cur:
            batches.append(cur)
    if shuffle:
        rng = np.random.default_rng(seed * 1_000_003 + epoch + 7)
        batches = [batches[j] for j in rng.permutation(len(batches))]
    return batches


class Prefetcher:
    """Liefert ``(epoch, batch_idx, batch)`` aus einem Hintergrund-Thread (ein Thread, begrenzte Warteschlange)."""

    def __init__(self, corpus: Corpus, indices: list[int], max_frames: int, seed: int, start_epoch: int = 0,
                 start_batch: int = 0, depth: int = 3, max_utts: int = 96):
        self.corpus, self.indices, self.max_frames, self.seed, self.max_utts = corpus, indices, max_frames, seed, max_utts
        self.lengths = np.array([it.n_frames for it in corpus.items])
        self.q: queue.Queue = queue.Queue(maxsize=depth)
        self.stop_flag = threading.Event()
        self.start_epoch, self.start_batch = start_epoch, start_batch
        self.thread = threading.Thread(target=self._run, daemon=True)
        self.thread.start()

    def plan(self, epoch: int) -> list[list[int]]:
        return plan_batches(self.lengths, self.indices, self.max_frames, self.seed, epoch, True, self.max_utts)

    def _run(self) -> None:
        try:
            epoch, first = self.start_epoch, self.start_batch
            while not self.stop_flag.is_set():
                plan = self.plan(epoch)
                for bi in range(first, len(plan)):
                    if self.stop_flag.is_set():
                        return
                    item = (epoch, bi, len(plan), self.corpus.collate(plan[bi]))
                    while not self.stop_flag.is_set():
                        try:
                            self.q.put(item, timeout=0.5)
                            break
                        except queue.Full:
                            continue
                epoch, first = epoch + 1, 0
        except Exception as e:  # noqa: BLE001 - an den Verbraucher weiterreichen
            self.q.put(e)

    def get(self):
        item = self.q.get()
        if isinstance(item, Exception):
            raise item
        return item

    def close(self) -> None:
        self.stop_flag.set()
        try:
            while True:
                self.q.get_nowait()
        except queue.Empty:
            pass


def eval_batches(corpus: Corpus, indices: list[int], max_frames: int = 8000) -> list[dict[str, torch.Tensor]]:
    """Feste, längensortierte Batches (z. B. für Val)."""
    lengths = np.array([it.n_frames for it in corpus.items])
    return [corpus.collate(b) for b in plan_batches(lengths, indices, max_frames, 0, 0, shuffle=False)]


# --------------------------------------------------------------------------------------------------
# Toy-Korpus (Tests/Plumbing ohne echte Daten)
# --------------------------------------------------------------------------------------------------
def write_toy_corpus(d: str | Path, n_utts: int = 40, n_symbols: int = 64, seed: int = 0, n_val: int = 4) -> Path:
    """Schreibt ein winziges, lernbares Korpus im echten Format (Mel/F0/Energie hängen deterministisch von den Symbolen ab)."""
    d = Path(d)
    d.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(seed)
    tmpl = rng.normal(-7.0, 1.5, size=(n_symbols, N_MELS)).astype(np.float32)
    sp = 2
    rows, mels, f0s, ens, durs, didx, idrows = [], [], [], [], [], [], []
    mel_off = dur_off = 0
    for u in range(n_utts):
        n = int(rng.integers(5, 14))
        body = rng.integers(3, n_symbols, size=n).tolist()
        ids = [sp] + body + [sp]
        dd = rng.integers(2, 7, size=len(ids)).astype(np.uint16)
        nf = int(dd.sum())
        sym_f = np.repeat(np.asarray(ids), dd)
        mel = tmpl[sym_f] + 0.05 * rng.normal(size=(nf, N_MELS)).astype(np.float32)
        voiced = (sym_f % 3) != 0
        f0 = np.where(voiced, 90.0 + 4.0 * (sym_f % 17), 0.0)
        en = 1.0 + (sym_f % 5).astype(np.float32)
        uid = f"toy{u:04d}"
        rows.append(dict(id=uid, text=" ".join(map(str, body)), split="val" if u < n_val else "train", n_samples=nf * 256,
                         wav_offset=mel_off * 256, n_frames=nf, mel_offset=mel_off))
        mels.append(mel)
        f0s.append(f0)
        ens.append(en)
        durs.append(dd)
        didx.append(dict(id=uid, offset=dur_off, n=len(ids), ok=True))
        idrows.append(dict(id=uid, ids=ids))
        mel_off += nf
        dur_off += len(ids)
    np.concatenate(mels).astype(np.float16).tofile(d / "mel.f16")
    np.concatenate(f0s).astype(np.float16).tofile(d / "f0.f16")
    np.concatenate(ens).astype(np.float16).tofile(d / "energy.f16")
    np.concatenate(durs).astype(np.uint16).tofile(d / "dur.u16")
    for name, recs in (("manifest.jsonl", rows), ("dur_index.jsonl", didx), ("ids.jsonl", idrows)):
        with open(d / name, "w", encoding="utf-8") as f:
            f.writelines(json.dumps(r) + "\n" for r in recs)
    allmel = np.concatenate(mels)
    (d / "meta.json").write_text(json.dumps(dict(mel_mean=allmel.mean(0).tolist(), mel_std=allmel.std(0).tolist())))
    (d / "ids_meta.json").write_text(json.dumps(dict(source="toy", n_symbols=n_symbols)))
    return d


def _main() -> None:
    import argparse

    ap = argparse.ArgumentParser(description="Daten-Check/ID-Cache für das Akustikmodell")
    ap.add_argument("--data", default=None)
    ap.add_argument("--rebuild-ids", action="store_true")
    a = ap.parse_args()
    if a.rebuild_ids:
        build_ids_cache(a.data, force=True)
    c = load_corpus(a.data)
    print(json.dumps(c.report, indent=1))
    print("Norm:", {k: v for k, v in c.norm.to_meta().items() if not isinstance(v, list)})
    tr = c.split("train")
    print(f"train: {len(tr)} Äußerungen, {sum(c.items[i].n_frames for i in tr) / 86.13 / 3600:.2f} h, "
          f"max Symbole {max(len(it.ids) for it in c.items)}")


if __name__ == "__main__":
    _main()
