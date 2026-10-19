"""STT-Inferenz: ``Recognizer`` (Offline-Erkennung langer Audios) – Streaming siehe ``stimme.stt.streaming``.

Ablauf einer Erkennung::

    Audio -> Mono/16 kHz -> VAD-Segmentierung (<= max_segment_s, Schnitt an Energieminima, keine Überlappung)
          -> je Segment: DC-Entfernung, Pegelnormierung (aktiver Pegel), stt_fbank, (Quantisierungs-Roundtrip),
             feat_mean/std, Conformer-CTC, log_softmax
          -> Decoder (CTC-Beam-Search + n-Gram-LM, sonst greedy) -> Wörter mit Zeitstempel und Konfidenz

Thread-Sicherheit: ``Recognizer`` darf von mehreren Threads gleichzeitig benutzt werden (z. B. Server). Der
Modell-Forward wird per ``Lock`` serialisiert (Torch nutzt dabei ohnehin alle konfigurierten Threads), ebenso
die Beam-Search (Python, GIL-gebunden, Decoder-Objekte müssen nicht thread-sicher sein). Features, Pegel,
Resampling und Greedy-Dekodierung laufen parallel in den aufrufenden Threads. Das Modell wird nur einmal geladen.
"""
from __future__ import annotations

import importlib
import logging
import math
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import NamedTuple

import numpy as np

from stimme.config import MODELS, STT, STT_DATA
from stimme.stt.vad import FRAME, HOP, SR, Segmenter, SegmenterConfig, VADConfig

log = logging.getLogger("stimme.stt")

MODEL_FILES = ("model.pt", "ckpt_best.pt", "ckpt_last.pt")
DEFAULT_DECODE = {"beam_size": 24, "lm_weight": 0.5, "word_bonus": 1.0, "token_prune": -10.0,
                  "top_k": 20, "oov_penalty": -5.0, "oov_char_penalty": 0.0}  # wie Defaults von CTCBeamSearch
DEFAULT_TARGET_DBFS = -25.0  # aktiver Sprachpegel der MLS-Dev-Äußerungen (Median -25,2 dBFS, gemessen)
MAX_GAIN_DB = 30.0
MIN_GAIN_DB = -20.0
SILENCE_DBFS = -58.0  # Segmente mit geringerem aktivem Pegel werden nicht dekodiert (nur Rauschen/Stille)
MIN_DECODE_S = 0.5  # kürzere Segmente werden mit Nullen aufgefüllt (Subsampling/Faltung brauchen etwas Kontext)


def _auto_bf16() -> bool:
    """bf16-Autocast nur dort, wo die CPU es nativ beschleunigt (AMX/AVX512-bf16); sonst wäre es langsamer."""
    try:
        import torch

        return bool(torch.cpu._is_amx_tile_supported() or torch.cpu._is_avx512_bf16_supported())
    except Exception:  # noqa: BLE001
        return False


class ModelNotFoundError(FileNotFoundError):
    """Kein (vollständiges) trainiertes STT-Modell gefunden."""


class ModelLoadError(RuntimeError):
    """Modelldatei vorhanden, aber nicht ladbar oder inkonsistent."""


class Word(NamedTuple):
    text: str
    start: float  # Sekunden (absolut im Audio)
    end: float
    confidence: float  # 0..1, geometrisches Mittel der Token-Posteriors

    @property
    def word(self) -> str:  # Alias (Server-Konvention: ``w.word``)
        return self.text


@dataclass
class SegmentResult:
    start_s: float
    end_s: float
    text: str
    words: list[Word] = field(default_factory=list)
    compute_s: float = 0.0
    text_raw: str = ""  # Original der STT (klein, ohne Satzzeichen); ``text`` ist nach der Nachbearbeitung formatiert

    def __post_init__(self) -> None:
        if not self.text_raw:
            self.text_raw = self.text

    def to_dict(self) -> dict:
        return {"start": self.start_s, "end": self.end_s, "text": self.text}


@dataclass
class TranscribeResult:
    text: str
    words: list[Word]
    duration_s: float
    rtf: float  # Rechenzeit / Audiodauer
    segments: list[SegmentResult] = field(default_factory=list)
    compute_s: float = 0.0
    text_raw: str = ""  # Original der STT; ``text`` hat Groß-/Kleinschreibung + Interpunktion, falls ``punct.pt`` vorhanden
    punctuated: bool = False

    def __post_init__(self) -> None:
        if not self.text_raw:
            self.text_raw = self.text

    def to_dict(self) -> dict:
        """JSON-fähig (für ``verbose_json`` im Server)."""
        return {
            "text": self.text,
            "text_raw": self.text_raw,
            "duration": self.duration_s,
            "rtf": self.rtf,
            "words": [{"word": w.text, "start": w.start, "end": w.end, "confidence": w.confidence} for w in self.words],
            "segments": [s.to_dict() for s in self.segments],
        }


def punctuate_result(res: TranscribeResult, punctuator) -> TranscribeResult:
    """Setzt Groß-/Kleinschreibung und Interpunktion (in place). ``text_raw`` und ``Word``-Zeitstempel bleiben unverändert.

    Der Gesamttext wird in einem Zug formatiert (Kontext über Segmentgrenzen); die Segmenttexte werden anhand der
    Wortzahlen aus dem Ergebnis zurückgeschnitten. Das Modell ändert nie die Wortzahl."""
    raw = res.text_raw or res.text
    words = raw.split()
    if not words:
        return res
    out = punctuator.restore_words(words)
    if len(out) != len(words):  # defensiv: nie Wörter verlieren
        return res
    res.text_raw, res.text, res.punctuated = raw, " ".join(out), True
    counts = [len((s.text_raw or s.text).split()) for s in res.segments]
    if res.segments and sum(counts) == len(out):
        i = 0
        for seg, n in zip(res.segments, counts):
            seg.text_raw = seg.text_raw or seg.text
            seg.text = " ".join(out[i : i + n])
            i += n
    return res


# ------------------------------------------------------------------------------------ Audio-Helfer
def to_mono_float32(wav, *, allow_channels_first: bool = True) -> np.ndarray:
    """Beliebiges Array -> 1-D float32 in etwa [-1, 1]. int16/int32 werden skaliert, Mehrkanal gemittelt
    (Form ``[n, ch]``; ``[ch, n]`` wird erkannt, wenn die erste Achse <= 8 und deutlich kürzer ist), NaN/Inf -> 0."""
    x = np.asarray(wav)
    if x.dtype.kind in "iu":
        info = np.iinfo(x.dtype)
        x = x.astype(np.float32) / float(max(abs(info.min), info.max)) if x.dtype.kind == "i" else (
            x.astype(np.float32) - (info.max + 1) / 2
        ) / ((info.max + 1) / 2)
    elif x.dtype != np.float32:
        x = x.astype(np.float32)
    if x.ndim == 2:
        if allow_channels_first and x.shape[0] <= 8 and x.shape[0] < x.shape[1]:
            x = x.mean(axis=0)
        else:
            x = x.mean(axis=1)
    elif x.ndim != 1:
        raise ValueError(f"Audio muss 1-D oder 2-D sein, bekam Form {x.shape}")
    if not np.isfinite(x).all():
        x = np.nan_to_num(x, nan=0.0, posinf=0.0, neginf=0.0)
    return np.ascontiguousarray(x, dtype=np.float32)


_BLOCKWISE_FROM_S = 600.0  # ab dieser Eingabedauer wird blockweise resampelt (Speicher)


def resample_to_16k(x: np.ndarray, sr: int, blockwise: bool | None = None) -> np.ndarray:
    """Resampling auf 16 kHz (Polyphasen-FIR, ``scipy.signal.resample_poly`` mit Standard-Kaiser-Filter), float32.

    Bewusst nicht ``stimme.audio.io.resample``: dessen Filter wird dort doppelt mit ``up`` skaliert (scipy wendet
    ``h *= up`` auch auf Array-Fenster an) -> Pegelfehler bei ``up > 1`` (z. B. 44,1 kHz -> 16 kHz: +44 dB).
    Lange Signale (> 10 min) werden blockweise verarbeitet (``IncrementalResampler``, gleiches Ergebnis)."""
    sr = int(sr)
    if sr <= 0:
        raise ValueError(f"Ungültige Abtastrate: {sr}")
    if sr == SR or x.size == 0:
        return x.astype(np.float32, copy=False)
    if blockwise is None:
        blockwise = len(x) > _BLOCKWISE_FROM_S * sr
    if blockwise:
        rs = IncrementalResampler(sr)
        step = 30 * sr
        parts = [rs.process(x[i : i + step]) for i in range(0, len(x), step)]
        parts.append(rs.flush())
        return np.concatenate(parts).astype(np.float32, copy=False)
    from scipy.signal import resample_poly

    g = math.gcd(sr, SR)
    return resample_poly(x.astype(np.float64), SR // g, sr // g).astype(np.float32)


class IncrementalResampler:
    """Blockweises ``resample_poly`` mit Kontext, bit-genau (bis auf Rundung) gleich dem Ganzsignal-Resampling.

    Blöcke beginnen an Vielfachen von ``down`` (Phasenlage) und tragen links/rechts ``hin`` Eingabesamples Kontext;
    nur Ausgaben, deren Filterträger vollständig bekannt ist, werden freigegeben."""

    def __init__(self, sr_in: int):
        sr_in = int(sr_in)
        if sr_in <= 0:
            raise ValueError(f"Ungültige Abtastrate: {sr_in}")
        self.sr_in = sr_in
        g = math.gcd(sr_in, SR)
        self.up, self.down = SR // g, sr_in // g
        self.passthrough = sr_in == SR
        half = 10 * max(self.up, self.down)  # Halblänge des scipy-Standardfilters (Eingabe-Taps = half / up)
        self.hin = math.ceil(half / self.up) + 2
        self.reset()

    def reset(self) -> None:
        self._buf = np.zeros(0, np.float64)
        self._buf_start = 0
        self._n_in = 0
        self._n_out = 0

    def _emit(self, n_end: int) -> np.ndarray:
        from scipy.signal import resample_poly

        up, down, hin = self.up, self.down, self.hin
        n0 = self._n_out
        if n_end <= n0:
            return np.zeros(0, np.float32)
        m0 = max(0, (n0 * down) // up - hin)
        m0 -= m0 % down
        m1 = min(self._n_in, ((n_end - 1) * down) // up + hin + 1)
        blk = self._buf[m0 - self._buf_start : m1 - self._buf_start]
        y = resample_poly(blk, up, down)
        base = (m0 // down) * up
        out = y[n0 - base : n_end - base].astype(np.float32)
        self._n_out = n_end
        keep = max(0, (n_end * down) // up - hin)
        keep -= keep % down
        if keep > self._buf_start:
            self._buf = self._buf[keep - self._buf_start :]
            self._buf_start = keep
        return out

    def process(self, x: np.ndarray) -> np.ndarray:
        if self.passthrough:
            return np.asarray(x, np.float32)
        self._buf = np.concatenate([self._buf, np.asarray(x, np.float64)])
        self._n_in += len(x)
        m = self._n_in - 1 - self.hin
        if m < 0:
            return np.zeros(0, np.float32)
        return self._emit(((m + 1) * self.up - 1) // self.down + 1)

    def flush(self) -> np.ndarray:
        if self.passthrough:
            return np.zeros(0, np.float32)
        return self._emit(-(-self._n_in * self.up // self.down))  # ceil(n_in * up / down)


def active_level_db(wav: np.ndarray) -> float:
    """Aktiver Sprachpegel in dBFS (RMS über Rahmen innerhalb 25 dB unterhalb des 95-%-Perzentils; -120 bei Stille)."""
    if len(wav) < FRAME:
        wav = np.pad(wav, (0, FRAME - len(wav)))
    n = (len(wav) - FRAME) // HOP + 1
    fr = np.lib.stride_tricks.sliding_window_view(wav, FRAME)[::HOP][:n].astype(np.float64)
    ms = (fr * fr).mean(axis=1)
    db = 10.0 * np.log10(ms + 1e-12)
    th = max(float(np.percentile(db, 95)) - 25.0, -90.0)
    sel = ms[db >= th]
    return float(10.0 * np.log10(sel.mean() + 1e-12)) if len(sel) else -120.0


def normalize_level(wav: np.ndarray, target_dbfs: float) -> tuple[np.ndarray, float]:
    """Skaliert auf aktiven Pegel ``target_dbfs`` (Verstärkung begrenzt, Spitze <= 0,98). Gibt (wav, gain_db) zurück."""
    lvl = active_level_db(wav)
    gain_db = float(np.clip(target_dbfs - lvl, MIN_GAIN_DB, MAX_GAIN_DB))
    g = 10.0 ** (gain_db / 20.0)
    peak = float(np.abs(wav).max()) if len(wav) else 0.0
    if peak * g > 0.98:
        g = 0.98 / peak
        gain_db = 20.0 * math.log10(g)
    return (wav * np.float32(g)).astype(np.float32), gain_db


# --------------------------------------------------------------------------------------- Dateisuche
def _search_candidates(model_dir: Path) -> list[Path]:
    return [model_dir / n for n in MODEL_FILES]


def resolve_model_files(model_dir: str | Path | None) -> tuple[Path, Path]:
    """-> (Verzeichnis, Checkpoint). ``model_dir`` darf auch direkt eine ``.pt``-Datei sein."""
    d = Path(model_dir) if model_dir is not None else MODELS / "stt"
    if d.is_file():
        return d.parent, d
    cands = _search_candidates(d)
    for c in cands:
        if c.is_file():
            return d, c
    tried = "\n  ".join(str(c) for c in cands)
    raise ModelNotFoundError(
        f"Kein trainiertes STT-Modell gefunden in '{d}'.\n"
        f"Gesucht wurde:\n  {tried}\n"
        "Es gibt keine vortrainierten Gewichte: das Modell muss zuerst selbst trainiert werden, z. B. "
        "`python -m stimme.stt.train --run NAME --threads 4 --max-hours H` (docs/ARCHITEKTUR.md §7), danach "
        "`python -m stimme.stt.export --ckpt <Lauf>/ckpt_best.pt` (schreibt model.pt und bpe.json nach models/stt/; "
        "optional lm.bin dazulegen). Alternativ ein Trainingslauf-Verzeichnis oder eine .pt-Datei angeben: "
        "Recognizer.load('<Pfad>')."
    )


def _load_punctuator(path: Path):
    """Lädt das Interpunktionsmodell, falls vorhanden; Fehler führen nie zum Abbruch der STT (nur Warnung)."""
    if not path.is_file():
        return None
    try:
        from stimme.stt.punct import Punctuator

        return Punctuator.load(path)
    except Exception as e:  # noqa: BLE001
        log.warning("Interpunktionsmodell %s nicht ladbar (%s) – Text bleibt klein/ohne Satzzeichen.", path, e)
        return None


def _find_bpe(model_dir: Path, meta: dict) -> Path:
    cands = [model_dir / "bpe.json"]
    bf = meta.get("bpe_file")
    if bf:
        cands.append(model_dir / bf)
    src = meta.get("bpe_src")
    if src:
        cands.append(Path(src))
    cands.append(STT_DATA / "bpe.json")
    for c in cands:
        if c.is_file():
            return c
    raise ModelNotFoundError(
        "Tokenizer (bpe.json) nicht gefunden. Gesucht: " + ", ".join(str(c) for c in cands)
        + ". Er wird mit dem Modell exportiert bzw. liegt unter $STIMME_DATA/stt/."
    )


def _import_attr(candidates: list[tuple[str, str]]):
    last: Exception | None = None
    for mod, attr in candidates:
        try:
            return getattr(importlib.import_module(mod), attr)
        except (ImportError, AttributeError) as e:  # noqa: PERF203
            last = e
    raise ImportError(f"Benötigtes Modul fehlt: {candidates} ({last})")


@dataclass
class _Decoded:
    text: str
    tokens: list[int]
    frames: list[int]
    score: float = 0.0


class _FallbackDecoder:
    """Minimaler Greedy-CTC-Decoder, falls ``stimme.stt.decoder`` nicht importierbar ist (nur Notnagel)."""

    @staticmethod
    def greedy_decode(logp: np.ndarray, tokenizer) -> _Decoded:
        best = logp.argmax(axis=1)
        toks, frames, prev = [], [], 0
        for t, k in enumerate(best):
            if k != 0 and k != prev:
                toks.append(int(k))
                frames.append(t)
            prev = int(k)
        return _Decoded(tokenizer.decode(toks), toks, frames, float(logp.max(axis=1).sum()))


# ----------------------------------------------------------------------------------------- Recognizer
class Recognizer:
    """Geladenes STT-System. Direkt konstruierbar (Tests mit Fake-Modell) oder per ``Recognizer.load``."""

    sample_rate = SR
    thread_safe = True  # Forward ist per _model_lock serialisiert; der Server braucht keinen globalen Lock

    def __init__(
        self,
        model,
        tokenizer,
        meta: dict | None = None,
        *,
        lm=None,
        use_lm: bool = True,
        decode_params: dict | None = None,
        device: str = "cpu",
        bf16: bool | None = None,
        fbank=None,
        decoder_module=None,
        target_dbfs: float | None = None,
        normalize: bool = True,
        max_segment_s: float | None = None,
        endpoint_silence_s: float = 0.7,
        vad_config: VADConfig | None = None,
        quantize_features: bool | None = None,
        source: str = "",
        punctuator=None,
    ):
        self.model = model
        self.tokenizer = tokenizer
        self.meta = dict(meta or {})
        self.lm = lm if use_lm else None
        self.device = device
        self.normalize = normalize
        inf = self.meta.get("inference", {}) if isinstance(self.meta.get("inference"), dict) else {}
        self.bf16 = bool(bf16 if bf16 is not None else inf.get("bf16", _auto_bf16()))
        self.target_dbfs = float(target_dbfs if target_dbfs is not None else inf.get("target_dbfs", DEFAULT_TARGET_DBFS))
        self.max_segment_s = float(max_segment_s if max_segment_s is not None else inf.get("max_segment_s", 16.0))
        self.endpoint_silence_s = float(endpoint_silence_s)
        self.vad_config = vad_config
        self.source = source
        self.punctuator = punctuator  # stimme.stt.punct.Punctuator oder None (dann bleibt der Text unverändert)
        import torch

        self._torch = torch
        sub = getattr(model, "subsampling", None) or self.meta.get("subsampling") or 8
        self.subsampling = int(sub)
        self.stride_s = self.subsampling * STT.hop / STT.sr  # Dauer eines Encoder-Frames (80 ms)
        mean, std = self.meta.get("feat_mean"), self.meta.get("feat_std")
        if mean is None or std is None:
            log.warning("Checkpoint-Meta ohne feat_mean/feat_std: Merkmale werden NICHT normalisiert.")
            mean, std = [0.0] * STT.n_mels, [1.0] * STT.n_mels
        self._mean = torch.tensor(mean, dtype=torch.float32)
        self._std = torch.tensor(std, dtype=torch.float32).clamp_min(1e-3)
        qm, qs = self.meta.get("q_min"), self.meta.get("q_step")
        self._quant = (float(qm), float(qs)) if (qm is not None and qs is not None and quantize_features is not False) else None
        self._fbank = fbank or _import_attr(
            [("stimme.audio.features", "stt_fbank"), ("stimme.audio.stt_features", "stt_fbank")]
        )
        if decoder_module is None:
            try:
                decoder_module = importlib.import_module("stimme.stt.decoder")
            except ImportError:
                log.warning("stimme.stt.decoder fehlt – einfacher eingebauter Greedy-Decoder, kein LM/Beam-Search.")
                decoder_module = _FallbackDecoder()
                self.lm = None
        self._dec = decoder_module
        params = dict(DEFAULT_DECODE)
        params.update({k: v for k, v in (self.meta.get("decode") or {}).items() if k in DEFAULT_DECODE})
        params.update({k: v for k, v in (decode_params or {}).items() if v is not None and k in DEFAULT_DECODE})
        self.decode_params = params
        self._beams: dict[tuple, object] = {}
        self._beam_lock = threading.Lock()
        self._model_lock = threading.Lock()
        ws = getattr(tokenizer, "word_start", None)
        self._word_start = list(ws) if ws is not None else None

    # --------------------------------------------------------------------------------- Laden
    @classmethod
    def load(
        cls,
        model_dir: str | Path | None = None,
        use_lm: bool = True,
        *,
        device: str = "cpu",
        threads: int | None = None,
        bf16: bool | None = None,
        beam_size: int | None = None,
        lm_weight: float | None = None,
        word_bonus: float | None = None,
        lm_path: str | Path | None = None,
        punct_path: str | Path | None = None,
        **kwargs,
    ) -> "Recognizer":
        """Lädt Modell (``model.pt``/``ckpt_best.pt``/``ckpt_last.pt``), ``bpe.json`` und optional ``lm.bin``.

        ``model_dir`` None -> ``MODELS/stt``; auch ein Trainingslauf-Verzeichnis oder eine ``.pt``-Datei ist erlaubt.
        Fehlende Gewichte -> ``ModelNotFoundError`` (deutsche Meldung mit Hinweis auf das Training). Fehlendes LM ->
        Warnung, es wird greedy dekodiert. Dekodierparameter: Argument > ``decode.json`` im Modellverzeichnis >
        ``meta["decode"]`` im Checkpoint > Standard (24 / 0,5 / 1,0)."""
        import json

        import torch

        d, ckpt = resolve_model_files(model_dir)
        if threads:
            torch.set_num_threads(int(threads))
        try:
            load_inference = _import_attr([("stimme.stt.model", "load_inference")])
            model, meta = load_inference(ckpt, device=device)
        except ImportError as e:
            raise ModelLoadError(f"STT-Modellmodul nicht verfügbar: {e}") from e
        except Exception as e:  # noqa: BLE001
            raise ModelLoadError(f"Checkpoint '{ckpt}' ist nicht ladbar: {e}") from e
        bpe_path = _find_bpe(d, meta)
        try:
            tokenizer = _import_attr([("stimme.text.bpe", "BPETokenizer")]).load(bpe_path)
        except ImportError as e:
            raise ModelLoadError(f"Tokenizer-Modul nicht verfügbar: {e}") from e
        v_model = int(getattr(model, "vocab_size", meta.get("vocab_size", len(tokenizer))))
        if v_model != len(tokenizer):
            raise ModelLoadError(f"Vokabulargröße passt nicht: Modell {v_model}, Tokenizer {len(tokenizer)} ({bpe_path}).")
        lm = None
        if use_lm:
            lmp = Path(lm_path) if lm_path else d / "lm.bin"
            if lmp.is_file():
                try:
                    NGramLM = _import_attr([("stimme.stt.lm", "NGramLM")])
                    lm = NGramLM.load(lmp)
                except Exception as e:  # noqa: BLE001
                    log.warning("Sprachmodell %s nicht ladbar (%s) – es wird ohne LM (greedy) dekodiert.", lmp, e)
            else:
                log.warning("Kein Sprachmodell (%s) – es wird ohne LM (greedy) dekodiert.", lmp)
        params: dict = {}
        dj = d / "decode.json"
        if dj.is_file():
            try:
                params.update(json.loads(dj.read_text(encoding="utf-8")))
            except Exception as e:  # noqa: BLE001
                log.warning("decode.json nicht lesbar: %s", e)
        params.update({k: v for k, v in (("beam_size", beam_size), ("lm_weight", lm_weight), ("word_bonus", word_bonus))
                       if v is not None})
        if "punctuator" not in kwargs:
            kwargs["punctuator"] = _load_punctuator(Path(punct_path) if punct_path else d / "punct.pt")
        rec = cls(
            model, tokenizer, meta, lm=lm, use_lm=use_lm, decode_params=params, device=device, bf16=bf16,
            source=str(ckpt), **kwargs,
        )
        return rec

    # ------------------------------------------------------------------------------ Eigenschaften
    @property
    def has_lm(self) -> bool:
        return self.lm is not None

    def info(self) -> dict:
        n_params = sum(p.numel() for p in self.model.parameters()) if hasattr(self.model, "parameters") else None
        return {
            "source": self.source, "has_lm": self.has_lm, "decode": dict(self.decode_params), "params": n_params,
            "vocab_size": len(self.tokenizer), "subsampling": self.subsampling, "stride_s": self.stride_s,
            "bf16": self.bf16, "target_dbfs": self.target_dbfs, "max_segment_s": self.max_segment_s,
            "dev": self.meta.get("dev"),
            "punct": self.punctuator is not None,
        }

    # ----------------------------------------------------------------------------------- Forward
    def _features(self, wav: np.ndarray):
        torch = self._torch
        f = torch.as_tensor(self._fbank(wav)).to(torch.float32)
        if self._quant is not None:  # wie im Training: uint8-quantisierte Merkmale
            q_min, q_step = self._quant
            f = torch.clamp(torch.round((f - q_min) / q_step), 0, 255) * q_step + q_min
        return (f - self._mean) / self._std

    def log_probs(self, wav16: np.ndarray) -> np.ndarray:
        """Log-Posteriors ``[T', V]`` (float32) für ein bereits normiertes 16-kHz-Segment."""
        torch = self._torch
        feats = self._features(wav16)
        x = feats.unsqueeze(0).to(self.device)
        x_len = torch.tensor([feats.shape[0]], dtype=torch.long, device=self.device)
        with self._model_lock, torch.inference_mode():
            if self.bf16:
                with torch.autocast("cpu", dtype=torch.bfloat16):
                    logits, out_len = self.model(x, x_len)
            else:
                logits, out_len = self.model(x, x_len)
            logp = torch.log_softmax(logits.float(), dim=-1)[0, : int(out_len[0])]
        return logp.cpu().numpy()

    # ----------------------------------------------------------------------------------- Dekoder
    def _beam(self, use_lm: bool | None, beam_size, lm_weight, word_bonus):
        lm = self.lm if use_lm is not False else None
        if lm is None:
            return None
        p = dict(self.decode_params)
        for k, v in (("beam_size", beam_size), ("lm_weight", lm_weight), ("word_bonus", word_bonus)):
            if v is not None:
                p[k] = v
        key = tuple(p[k] for k in DEFAULT_DECODE)
        with self._beam_lock:
            dec = self._beams.get(key)
            if dec is None:
                dec = self._dec.CTCBeamSearch(
                    self.tokenizer, lm, beam_size=int(p["beam_size"]), lm_weight=float(p["lm_weight"]),
                    word_bonus=float(p["word_bonus"]), token_prune=float(p["token_prune"]),
                    top_k=int(p["top_k"]), oov_penalty=float(p["oov_penalty"]),
                    oov_char_penalty=float(p["oov_char_penalty"]),
                )
                self._beams[key] = dec
        return dec

    def decode_logp(self, logp: np.ndarray, *, final: bool = True, use_lm: bool | None = None, beam_size=None,
                    lm_weight=None, word_bonus=None):
        """``final=True``: Beam-Search + LM (falls vorhanden), sonst greedy (Zwischenergebnisse)."""
        dec = self._beam(use_lm, beam_size, lm_weight, word_bonus) if final else None
        if dec is None:
            return self._dec.greedy_decode(logp, self.tokenizer)
        with self._beam_lock:
            return dec.decode(logp)

    # ------------------------------------------------------------------------------------ Wörter
    def _words(self, res, logp: np.ndarray, offset_s: float) -> list[Word]:
        text = (getattr(res, "text", "") or "").strip()
        words = text.split()
        if not words:
            return []
        tokens = list(getattr(res, "tokens", []) or [])
        frames = list(getattr(res, "frames", []) or [])
        n_tok = min(len(tokens), len(frames))
        T = logp.shape[0]
        groups: list[list[int]] = []
        if n_tok and self._word_start is not None:
            for k in range(n_tok):
                if not groups or self._word_start[tokens[k]]:
                    groups.append([k])
                else:
                    groups[-1].append(k)
        st = self.stride_s
        out: list[Word] = []
        if groups and len(groups) == len(words):
            tok_conf = []
            for k in range(n_tok):
                f0 = int(min(max(frames[k], 0), T - 1))
                f1 = int(frames[k + 1]) if k + 1 < n_tok else f0 + 3
                f1 = max(f0 + 1, min(f1, f0 + 4, T))
                tok_conf.append(float(np.exp(logp[f0:f1, tokens[k]].max())))
            for w, g in zip(words, groups):
                s = offset_s + frames[g[0]] * st
                e = offset_s + (frames[g[-1]] + 1) * st
                conf = float(np.exp(np.mean(np.log(np.clip([tok_conf[k] for k in g], 1e-6, 1.0)))))
                out.append(Word(w, s, e, min(1.0, conf)))
            for i in range(len(out) - 1):  # Wortenden nicht über den nächsten Anfang hinaus
                if out[i].end > out[i + 1].start:
                    out[i] = out[i]._replace(end=max(out[i].start, out[i + 1].start))
            return out
        # Rückfall: Wörter proportional zur Zeichenzahl über den Bereich der Emissionen verteilen
        if n_tok:
            a, b = frames[0] * st, (frames[n_tok - 1] + 1) * st
        else:
            a, b = 0.0, T * st
        tot = sum(len(w) for w in words) or 1
        t = a
        for w in words:
            dt = (b - a) * len(w) / tot
            out.append(Word(w, offset_s + t, offset_s + t + dt, 0.0))
            t += dt
        return out

    # ------------------------------------------------------------------------------- Ein Segment
    def prepare_segment(self, wav16: np.ndarray) -> np.ndarray | None:
        """DC-Entfernung, Pegelnormierung, Mindestlänge. None, wenn das Segment (praktisch) still ist."""
        x = np.asarray(wav16, np.float32)
        if x.size == 0:
            return None
        x = x - np.float32(x.mean())
        if active_level_db(x) < SILENCE_DBFS:
            return None
        if self.normalize:
            x, _ = normalize_level(x, self.target_dbfs)
        n_min = int(MIN_DECODE_S * SR)
        if len(x) < n_min:
            x = np.pad(x, (0, n_min - len(x)))
        return x

    def transcribe_segment(self, wav16: np.ndarray, offset_s: float = 0.0, *, final: bool = True,
                           words: bool = True, use_lm: bool | None = None, beam_size=None, lm_weight=None,
                           word_bonus=None) -> SegmentResult:
        """Erkennt ein einzelnes 16-kHz-Segment (<= ~20 s). Dies ist der gemeinsame Kern von Offline und Streaming."""
        t0 = time.perf_counter()
        n = len(wav16)
        x = self.prepare_segment(wav16)
        if x is None:
            return SegmentResult(offset_s, offset_s + n / SR, "", [], time.perf_counter() - t0)
        logp = self.log_probs(x)
        res = self.decode_logp(logp, final=final, use_lm=use_lm, beam_size=beam_size, lm_weight=lm_weight,
                               word_bonus=word_bonus)
        ws = self._words(res, logp, offset_s) if (words and final) else []
        text = (getattr(res, "text", "") or "").strip()
        return SegmentResult(offset_s, offset_s + n / SR, text, ws, time.perf_counter() - t0)

    # ----------------------------------------------------------------------------------- Offline
    def _fixed_chunks(self, x: np.ndarray) -> list[tuple[int, int]]:
        """Ohne VAD: gleichmäßige Stücke <= max_segment_s, Grenzen am energieärmsten 10-ms-Rahmen (+-1,5 s)."""
        n = len(x)
        m = int(self.max_segment_s * SR)
        if n <= m:
            return [(0, n)]
        k = math.ceil(n / m)
        cuts = [0]
        e = np.convolve(x.astype(np.float64) ** 2, np.ones(HOP) / HOP, mode="valid")[::HOP]
        for i in range(1, k):
            c = int(n * i / k)
            lo, hi = max(cuts[-1] + SR, c - int(1.5 * SR)), min(n - SR, c + int(1.5 * SR))
            if hi > lo:
                j = int(np.argmin(e[lo // HOP : hi // HOP])) + lo // HOP
                c = j * HOP
            cuts.append(c)
        cuts.append(n)
        return list(zip(cuts[:-1], cuts[1:]))

    def segment(self, wav16: np.ndarray, vad: bool = True) -> list[tuple[int, int]]:
        """Segmentgrenzen (Samples @16 kHz) – identisch zur Streaming-Segmentierung (gleicher ``Segmenter``)."""
        if not vad:
            return self._fixed_chunks(wav16)
        sg = Segmenter(self.vad_config, SegmenterConfig(endpoint_silence_s=self.endpoint_silence_s,
                                                         max_segment_s=self.max_segment_s))
        segs = sg.push(wav16) + sg.flush()
        return [(s.start, s.end) for s in segs]

    def punctuate(self, res: TranscribeResult) -> TranscribeResult:
        """Formatiert ``res.text`` (Groß-/Kleinschreibung, Interpunktion), falls ein Interpunktionsmodell geladen ist."""
        if self.punctuator is None:
            return res
        t0 = time.perf_counter()
        punctuate_result(res, self.punctuator)
        dt = time.perf_counter() - t0
        res.compute_s += dt
        if res.duration_s > 0:
            res.rtf = res.compute_s / res.duration_s
        return res

    def transcribe(self, wav, sr: int = SR, *, vad: bool = True, use_lm: bool | None = None, beam_size=None,
                   lm_weight=None, word_bonus=None, punctuate: bool = True) -> TranscribeResult:
        """Erkennt beliebig langes Audio (float/int16, Mono oder Mehrkanal, beliebige Abtastrate).

        ``punctuate=True`` (Standard): ``text`` bekommt Groß-/Kleinschreibung und Interpunktion, **sofern** ein
        Interpunktionsmodell geladen ist (``models/stt/punct.pt``); ``text_raw`` bleibt das Original, die Wortzeitstempel
        bleiben auf den Originalwörtern. ``punctuate=False`` oder ohne Modell: unverändert."""
        t0 = time.perf_counter()
        x = resample_to_16k(to_mono_float32(wav), sr)
        dur = len(x) / SR
        res_segs: list[SegmentResult] = []
        for a, b in self.segment(x, vad=vad):
            res_segs.append(self.transcribe_segment(x[a:b], a / SR, use_lm=use_lm, beam_size=beam_size,
                                                    lm_weight=lm_weight, word_bonus=word_bonus))
        res = self._assemble(res_segs, dur, time.perf_counter() - t0)
        return self.punctuate(res) if punctuate else res

    @staticmethod
    def _assemble(segs: list[SegmentResult], dur: float, compute_s: float) -> TranscribeResult:
        segs = [s for s in segs if s.text]
        words = [w for s in segs for w in s.words]
        return TranscribeResult(
            text=" ".join(s.text for s in segs), words=words, duration_s=dur,
            rtf=(compute_s / dur) if dur > 0 else 0.0, segments=segs, compute_s=compute_s,
        )

    def transcribe_file(self, path: str | Path, **kw) -> TranscribeResult:
        """Liest eine Audiodatei (WAV/FLAC/OGG/Opus/MP3, ggf. per ffmpeg) und erkennt sie."""
        try:
            from stimme.audio.io import load_audio

            wav, sr = load_audio(path)
        except ImportError:
            import soundfile as sf

            wav, sr = sf.read(str(path), dtype="float32", always_2d=False)
        return self.transcribe(wav, sr, **kw)

    # ----------------------------------------------------------------------------------- Streaming
    def stream(self, **kwargs):
        """Neue ``StreamingSession`` (Live-Mikrofon); mehrere Sitzungen teilen sich dieses Modell."""
        from stimme.stt.streaming import StreamingSession

        return StreamingSession(self, **kwargs)

    def warmup(self) -> float:
        """Ein Dummy-Forward (Allokatoren/Kernel aufwärmen). Gibt die Dauer in s zurück."""
        t = time.perf_counter()
        self.log_probs(np.random.default_rng(0).standard_normal(SR).astype(np.float32) * 0.05)
        return time.perf_counter() - t
