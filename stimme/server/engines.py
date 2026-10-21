"""Engine-Verwaltung für Server und CLI.

* lazy Laden (Singleton je Engine, Thread-Lock), Status ``geladen / Gewichte fehlen / Fehler``
* Inferenz wird über ``EngineManager.inference()`` serialisiert (torch nicht ungeschützt parallel)
* Threadzahl über die Umgebung ``STIMME_THREADS``
* Demo-Engines (``--demo``): Platzhalter-Töne bzw. Platzhaltertext, ohne Gewichte und ohne torch
"""
from __future__ import annotations

import hashlib
import logging
import os
import re
import threading
import time
from contextlib import contextmanager
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Iterator

import numpy as np

from stimme import config

log = logging.getLogger("stimme.server")

WEIGHT_SUFFIXES = {".pt", ".pth", ".safetensors", ".onnx", ".bin", ".npz"}
KIND_NAMES = {"tts": "Sprachausgabe", "tts_en": "englische Sprachausgabe", "stt": "Spracherkennung"}

# Stimmen: id -> Sprache, Engine-Slot (= Unterordner von models/), Anzeigename. "thorsten" ist der Standard.
VOICES: dict[str, dict[str, str]] = {
    "thorsten": {"lang": "de", "kind": "tts", "name": "Thorsten (Deutsch, männlich)"},
    "ljspeech": {"lang": "en", "kind": "tts_en", "name": "LJSpeech (English, female)"},
}
DEFAULT_VOICE = "thorsten"


def voice_kind(voice: str) -> str:
    """Engine-Slot einer Stimme (``tts`` oder ``tts_en``); unbekannte Stimme -> ``KeyError``."""
    return VOICES[voice]["kind"]
RETRY_AFTER_ERROR_S = 30.0


# --------------------------------------------------------------------------- Fehler

class EngineUnavailable(RuntimeError):
    """Engine kann nicht benutzt werden. ``state``: ``missing`` | ``error``. Meldung ist deutsch."""

    def __init__(self, kind: str, state: str, message: str, hint: str = "", detail: str = ""):
        super().__init__(message)
        self.kind = kind
        self.state = state
        self.message = message
        self.hint = hint
        self.detail = detail  # Originalmeldung der Engine (kann lokale Pfade enthalten: nur für CLI/Log, nie in API-Antworten)


class ServerBusy(RuntimeError):
    """Zu viele gleichzeitig wartende Inferenz-Anfragen."""


# --------------------------------------------------------------------------- Threads

def configured_threads() -> int | None:
    """``STIMME_THREADS`` als int >= 1 oder ``None`` (nicht gesetzt/ungültig)."""
    raw = os.environ.get("STIMME_THREADS", "").strip()
    if not raw:
        return None
    try:
        n = int(raw)
    except ValueError:
        log.warning("STIMME_THREADS=%r ist keine ganze Zahl und wird ignoriert.", raw)
        return None
    if n < 1:
        log.warning("STIMME_THREADS=%r muss >= 1 sein und wird ignoriert.", raw)
        return None
    return n


def apply_threads() -> int | None:
    """Setzt die torch-/BLAS-Threadzahl gemäß ``STIMME_THREADS``; gibt die Zahl zurück (oder ``None``)."""
    n = configured_threads()
    if n is None:
        return None
    os.environ.setdefault("OMP_NUM_THREADS", str(n))
    os.environ.setdefault("MKL_NUM_THREADS", str(n))
    try:
        import torch

        torch.set_num_threads(n)
    except Exception:  # torch fehlt oder Thread-Pool schon gesperrt: nicht fatal
        log.debug("torch.set_num_threads(%d) nicht möglich", n, exc_info=True)
    return n


# --------------------------------------------------------------------------- Gewichte-Suche

def model_dir(kind: str, root: Path | str | None = None) -> Path:
    return Path(root if root is not None else config.MODELS) / kind


def find_weights(kind: str, root: Path | str | None = None) -> list[tuple[str, int, float]]:
    """Gewichtsdateien unter ``<models>/<kind>`` als ``(relativer Name, Bytes, mtime)``."""
    base = model_dir(kind, root)
    out: list[tuple[str, int, float]] = []
    if not base.is_dir():
        return out
    for p in sorted(base.rglob("*")):
        try:
            if p.is_file() and p.suffix.lower() in WEIGHT_SUFFIXES:
                st = p.stat()
                out.append((str(p.relative_to(base)), st.st_size, st.st_mtime))
        except OSError:
            continue
    return out


def missing_texts(kind: str) -> tuple[str, str]:
    """(Meldung, Hinweis) für fehlende Gewichte."""
    name = KIND_NAMES[kind]
    message = (
        f"Die {name} ist noch nicht verfügbar: Es liegen keine trainierten Gewichte vor "
        f"(erwartet unter models/{kind} bzw. $STIMME_MODELS/{kind}). "
        f"Sie entstehen durch eigenes Training (docs/ARCHITEKTUR.md, Abschnitt 7) und werden nach models/{kind} exportiert. "
        "Zum Ausprobieren ohne Modelle: stimme serve --demo."
    )
    hint = f"Gewichte nach models/{kind} exportieren oder mit --demo starten."
    return message, hint


# --------------------------------------------------------------------------- Demo-Engines

@dataclass
class DemoPartial:
    text: str
    is_final: bool = False
    start: float | None = None
    end: float | None = None
    words: list[tuple[str, float, float, float]] = field(default_factory=list)


@dataclass
class DemoResult:
    text: str
    words: list[tuple[str, float, float, float]] = field(default_factory=list)
    duration_s: float = 0.0


_SENTENCE_RE = re.compile(r"[^.!?…]+[.!?…]*\s*")


def split_sentences(text: str) -> list[str]:
    parts = [m.group(0).strip() for m in _SENTENCE_RE.finditer(text)]
    return [p for p in parts if p]


class DemoSynthesizer:
    """Erzeugt kurze Silben-Chirps passend zur Textlänge (nur für UI-Entwicklung, keine echte Sprache)."""

    sr = 22050
    supports_pitch = True
    is_demo = True

    def __init__(self, delay_per_sentence: float = 0.0):
        self.delay = float(delay_per_sentence)

    @staticmethod
    def _word_tone(word: str, sr: int, speed: float, pitch_shift: float) -> np.ndarray:
        h = int(hashlib.md5(word.lower().encode("utf-8")).hexdigest()[:6], 16)
        base = 120.0 + (h % 140)  # 120..260 Hz
        base *= 2.0 ** (pitch_shift / 12.0)
        syllables = max(1, len(re.findall(r"[aeiouyäöüAEIOUYÄÖÜ]+", word)))
        dur = (0.07 + 0.16 * syllables) / max(speed, 0.1)
        n = max(int(dur * sr), 8)
        t = np.arange(n) / sr
        glide = 1.0 + 0.18 * np.sin(np.pi * t / dur) + (0.06 if h % 2 else -0.06) * (t / dur)
        phase = 2 * np.pi * np.cumsum(base * glide) / sr
        wave = np.zeros(n)
        for k in range(1, 31):  # Obertonreihe mit grob sprachähnlichen Formanten (500/1500/2500 Hz)
            f = base * k
            if f > 6500:
                break
            gain = sum(a * np.exp(-0.5 * ((f - c) / w) ** 2) for a, c, w in ((1.0, 500, 250), (0.6, 1500, 350), (0.35, 2500, 450)))
            wave += (gain + 0.04) / k ** 0.6 * np.sin(k * phase + 0.4 * k)
        wave *= 0.5 + 0.5 * np.sin(2 * np.pi * syllables / dur * t - np.pi / 2) ** 2  # Silbenrhythmus
        wave += 0.05 * np.random.default_rng(h).standard_normal(n) * np.exp(-t / 0.05)  # kurzes Anhauchen am Wortanfang
        fade = max(int(0.012 * sr), 1)
        env = np.ones(n)
        env[:fade] = np.linspace(0.0, 1.0, fade)
        env[-fade:] = np.minimum(env[-fade:], np.linspace(1.0, 0.0, fade))
        return (0.45 * wave / max(float(np.max(np.abs(wave))), 1e-6) * env * 0.6).astype(np.float32)

    def synthesize(self, text: str, speed: float = 1.0, pitch_shift: float = 0.0) -> np.ndarray:
        words = re.findall(r"[\w\-äöüÄÖÜß]+|[.,;:!?…]", text)
        if not any(w not in ",;:.!?…" for w in words):
            return np.zeros(0, np.float32)  # nur Satzzeichen: nichts Sprechbares
        pieces: list[np.ndarray] = []
        gap = int(0.05 / max(speed, 0.1) * self.sr)
        for w in words:
            if w in ",;:":
                pieces.append(np.zeros(int(0.22 / max(speed, 0.1) * self.sr), np.float32))
            elif w in ".!?…":
                pieces.append(np.zeros(int(0.45 / max(speed, 0.1) * self.sr), np.float32))
            else:
                pieces.append(self._word_tone(w, self.sr, speed, pitch_shift))
                pieces.append(np.zeros(gap, np.float32))
        if not pieces:
            return np.zeros(0, np.float32)
        return np.concatenate(pieces)

    def stream(self, text: str, **kw: Any) -> Iterator[np.ndarray]:
        for sentence in split_sentences(text):
            if self.delay:
                time.sleep(self.delay)
            yield self.synthesize(sentence, **kw)


DEMO_SENTENCES = (
    "Dies ist ein Platzhaltertext aus dem Demo-Modus.",
    "Hier erscheint später die echte Erkennung deiner Sprache.",
    "Im Demo-Modus werden keine Modelle benötigt.",
    "Die Oberfläche lässt sich so ohne Gewichte ausprobieren.",
)
_FRAME_S = 0.05
_SPEECH_RMS = 0.01
_WORDS_PER_SEC = 2.5
_END_SILENCE_S = 0.6


def _demo_words(sentence: str, n: int, t0: float) -> list[tuple[str, float, float, float]]:
    words = sentence.split()[:n]
    step = 1.0 / _WORDS_PER_SEC
    return [(w, round(t0 + i * step, 3), round(t0 + (i + 1) * step - 0.05, 3), 0.5) for i, w in enumerate(words)]


class DemoRecognizer:
    """Liefert Platzhaltertext; die Wortzahl folgt der gesprochenen (lauten) Audiodauer."""

    sr = 16000
    is_demo = True

    @staticmethod
    def _active_seconds(wav: np.ndarray, sr: int) -> float:
        n = max(int(_FRAME_S * sr), 1)
        m = (len(wav) // n) * n
        if m == 0:
            return 0.0
        rms = np.sqrt(np.mean(wav[:m].astype(np.float64).reshape(-1, n) ** 2, axis=1))
        return float((rms > _SPEECH_RMS).sum() * _FRAME_S)

    def transcribe(self, wav: np.ndarray, sr: int) -> DemoResult:
        wav = np.asarray(wav, dtype=np.float32)
        dur = len(wav) / float(sr) if sr else 0.0
        active = self._active_seconds(wav, sr)
        n_words = int(active * _WORDS_PER_SEC)
        words: list[tuple[str, float, float, float]] = []
        k = 0
        while len(words) < n_words:
            sentence = DEMO_SENTENCES[k % len(DEMO_SENTENCES)]
            words += _demo_words(sentence, n_words - len(words), len(words) / _WORDS_PER_SEC)
            k += 1
        return DemoResult(" ".join(w[0] for w in words), words, dur)

    def stream(self) -> "DemoStreamingSession":
        return DemoStreamingSession()


class DemoStreamingSession:
    """Teiltext wächst mit der Sprechdauer; nach 0,6 s Stille wird der Satz final.

    Spiegelt die Form der echten ``StreamingSession``: ``feed``/``flush`` liefern Listen von Ereignissen,
    ``finalize`` das Gesamtergebnis der ganzen Sitzung.
    """

    def __init__(self) -> None:
        self._sentence_idx = 0
        self._active = 0.0
        self._silence = 0.0
        self._total = 0.0
        self._seg_start = 0.0
        self._last_text = ""
        self._pending = np.zeros(0, np.float32)
        self._words: list[tuple[str, float, float, float]] = []
        self._flushed = False

    def _current(self) -> tuple[str, list[tuple[str, float, float, float]]]:
        sentence = DEMO_SENTENCES[self._sentence_idx % len(DEMO_SENTENCES)]
        n = min(int(self._active * _WORDS_PER_SEC), len(sentence.split()))
        words = _demo_words(sentence, n, self._seg_start)
        return " ".join(sentence.split()[:n]), words

    def _close_segment(self, text: str, words: list) -> DemoPartial:
        self._words += words
        ev = DemoPartial(text, True, self._seg_start, self._total, list(words))
        self._sentence_idx += 1
        self._active = self._silence = 0.0
        self._last_text = ""
        return ev

    def feed(self, chunk: np.ndarray, sr: int = 16000) -> list[DemoPartial]:
        chunk = np.asarray(chunk)
        if chunk.dtype == np.int16:
            chunk = chunk.astype(np.float32) / 32768.0
        buf = np.concatenate([self._pending, chunk.astype(np.float32)])
        n = max(int(_FRAME_S * sr), 1)
        usable = (len(buf) // n) * n
        self._pending = buf[usable:]
        events: list[DemoPartial] = []
        for frame in buf[:usable].reshape(-1, n):
            self._total += _FRAME_S
            if float(np.sqrt(np.mean(frame.astype(np.float64) ** 2))) > _SPEECH_RMS:
                if self._active == 0.0:
                    self._seg_start = self._total - _FRAME_S
                self._active += _FRAME_S
                self._silence = 0.0
            elif self._active > 0.0:
                self._silence += _FRAME_S
                text, words = self._current()
                if self._silence >= _END_SILENCE_S and text and self._active >= 0.4:
                    events.append(self._close_segment(text, words))
        text, _ = self._current() if self._active > 0 else ("", [])
        if text and text != self._last_text:
            self._last_text = text
            events.append(DemoPartial(text, False, self._seg_start, self._total))
        return events

    def flush(self) -> list[DemoPartial]:
        if self._flushed:
            return []
        self._flushed = True
        text, words = self._current() if self._active > 0 else ("", [])
        return [self._close_segment(text, words)] if text else []

    def finalize(self) -> DemoResult:
        self.flush()
        return DemoResult(" ".join(w[0] for w in self._words), list(self._words), self._total)


def make_demo_engines() -> tuple[DemoRecognizer, DemoSynthesizer]:
    try:
        delay = float(os.environ.get("STIMME_DEMO_DELAY", "0"))
    except ValueError:
        delay = 0.0
    return DemoRecognizer(), DemoSynthesizer(delay_per_sentence=delay)


# --------------------------------------------------------------------------- Manager

def load_recognizer(model_dir_: Path | None = None, use_lm: bool = True) -> Any:
    """Echten Recognizer laden (``ImportError``/``ModelNotFoundError`` wandern zum Aufrufer)."""
    from stimme.stt.recognizer import Recognizer

    return Recognizer.load(model_dir_, use_lm=use_lm)


def load_synthesizer(model_dir_: Path | None = None, vocoder: str = "neural", lang: str | None = None) -> Any:
    """Echten Synthesizer laden (``ImportError``/``ModelNotFoundError`` wandern zum Aufrufer). ``lang="en"``: englische Stimme."""
    from stimme.tts.synth import Synthesizer

    if lang == "en" and vocoder == "neural":
        vocoder = "auto"  # models/tts_en enthält nur vocoder_sf.pt
    return Synthesizer.load(model_dir_, vocoder=vocoder, lang=lang)


def _is_model_not_found(exc: BaseException) -> bool:
    return type(exc).__name__ == "ModelNotFoundError" or isinstance(exc, FileNotFoundError)


@dataclass
class _Slot:
    kind: str
    instance: Any = None
    state: str = "unloaded"  # unloaded | loading | loaded | demo | missing | error
    message: str = ""
    hint: str = ""
    detail: str = ""
    fail_sig: tuple | None = None
    fail_time: float = 0.0
    load_seconds: float | None = None
    lock: threading.Lock = field(default_factory=threading.Lock)
    injected: bool = False


class EngineManager:
    """Hält Recognizer und Synthesizer; lädt lazy und thread-sicher."""

    def __init__(
        self,
        recognizer: Any = None,
        synthesizer: Any = None,
        *,
        demo: bool = False,
        model_root: Path | str | None = None,
        vocoder: str = "neural",
        use_lm: bool = True,
        stt_loader: Callable[[], Any] | None = None,
        tts_loader: Callable[[], Any] | None = None,
        tts_en_loader: Callable[[], Any] | None = None,
        max_pending: int = 16,
    ):
        self.demo = demo
        self.model_root = Path(model_root) if model_root is not None else None
        self.vocoder = vocoder
        self.use_lm = use_lm
        self.max_pending = max_pending
        self._infer_lock = threading.Lock()
        self._pending = 0
        self._pending_lock = threading.Lock()
        self._slots = {"stt": _Slot("stt"), "tts": _Slot("tts"), "tts_en": _Slot("tts_en")}
        self._loaders: dict[str, Callable[[], Any]] = {
            "stt": stt_loader or self._load_stt,
            "tts": tts_loader or self._load_tts,
            "tts_en": tts_en_loader or self._load_tts_en,
        }
        self.threads: int | None = None
        if demo:
            demo_stt, demo_tts = make_demo_engines()
            recognizer = recognizer or demo_stt
            synthesizer = synthesizer or demo_tts
        tts_en_inst = demo_tts if demo else None  # Demo: dieselbe Platzhalterstimme für beide Stimmen
        for kind, inst in (("stt", recognizer), ("tts", synthesizer), ("tts_en", tts_en_inst)):
            if inst is not None:
                s = self._slots[kind]
                s.instance, s.injected = inst, True
                s.state = "demo" if (demo or getattr(inst, "is_demo", False)) else "loaded"

    # -- Standard-Lader
    def _load_stt(self) -> Any:
        d = model_dir("stt", self.model_root) if self.model_root is not None else None
        return load_recognizer(d, self.use_lm)

    def _load_tts(self) -> Any:
        d = model_dir("tts", self.model_root) if self.model_root is not None else None
        return load_synthesizer(d, self.vocoder)

    def _load_tts_en(self) -> Any:
        d = model_dir("tts_en", self.model_root) if self.model_root is not None else None
        return load_synthesizer(d, self.vocoder, lang="en")

    def voice_status(self) -> dict[str, dict[str, Any]]:
        """Zustand je Stimme (``state``/``ready``) – für ``/v1/models`` und die Oberfläche; zählt nicht in ``status()``."""
        out = {}
        for vid, v in VOICES.items():
            st = self._status(v["kind"])
            out[vid] = {"language": v["lang"], "name": v["name"], "state": st["state"], "ready": st["ready"]}
        return out

    # -- Signatur der Gewichtsdateien: neu laden, sobald sich etwas ändert
    def _signature(self, kind: str) -> tuple:
        return tuple((n, s, m) for n, s, m in find_weights(kind, self.model_root))

    def get(self, kind: str) -> Any:
        """Engine liefern (lädt beim ersten Aufruf). Wirft :class:`EngineUnavailable`."""
        slot = self._slots[kind]
        if slot.instance is not None:
            return slot.instance
        with slot.lock:
            if slot.instance is not None:
                return slot.instance
            sig = self._signature(kind)
            if slot.state in ("missing", "error") and slot.fail_sig == sig:
                if slot.state == "missing" or time.monotonic() - slot.fail_time < RETRY_AFTER_ERROR_S:
                    raise EngineUnavailable(kind, slot.state, slot.message, slot.hint, slot.detail)
            slot.state = "loading"
            self.threads = apply_threads() or self.threads
            t0 = time.perf_counter()
            try:
                inst = self._loaders[kind]()
            except ImportError as exc:
                msg = f"Das Modul für die {KIND_NAMES[kind]} ist nicht installiert oder unvollständig ({exc.name or 'Import'})."
                log.error("%s: %s", kind, exc)
                self._fail(slot, "error", msg, "", sig)
            except Exception as exc:
                if _is_model_not_found(exc):
                    msg, hint = missing_texts(kind)
                    log.warning("%s: Gewichte fehlen (%s)", kind, exc)
                    self._fail(slot, "missing", msg, hint, sig, str(exc))
                log.exception("%s: Laden fehlgeschlagen", kind)
                msg = f"Die {KIND_NAMES[kind]} konnte nicht geladen werden (siehe Server-Log)."
                self._fail(slot, "error", msg, "Die Gewichtsdateien könnten beschädigt oder inkompatibel sein.", sig)
            slot.load_seconds = time.perf_counter() - t0
            slot.instance, slot.state, slot.message, slot.hint = inst, "loaded", "", ""
            log.info("%s geladen in %.1f s", KIND_NAMES[kind], slot.load_seconds)
            return inst

    def _fail(self, slot: _Slot, state: str, message: str, hint: str, sig: tuple, detail: str = "") -> None:
        slot.state, slot.message, slot.hint, slot.detail = state, message, hint, detail
        slot.fail_sig, slot.fail_time = sig, time.monotonic()
        raise EngineUnavailable(slot.kind, state, message, hint, detail)

    def is_loaded(self, kind: str) -> bool:
        return self._slots[kind].instance is not None

    def recognizer(self) -> Any:
        return self.get("stt")

    def synthesizer(self) -> Any:
        return self.get("tts")

    def preload(self) -> None:
        """Beide Engines laden (Fehler werden nur protokolliert)."""
        for kind in ("tts", "stt"):
            try:
                self.get(kind)
            except EngineUnavailable as exc:
                log.warning("Vorladen %s: %s", kind, exc.message)

    # -- Status
    def status(self) -> dict[str, dict[str, Any]]:
        return {kind: self._status(kind) for kind in ("tts", "stt")}

    def _status(self, kind: str) -> dict[str, Any]:
        slot = self._slots[kind]
        weights = find_weights(kind, self.model_root)
        info: dict[str, Any] = {
            "state": slot.state,
            "ready": False,
            "message": slot.message,
            "hint": slot.hint,
            "weights": [{"name": n, "bytes": s} for n, s, _ in weights],
        }
        if slot.state in ("loaded", "demo"):
            info["ready"] = True
            if slot.state == "demo":
                info["message"] = "Demo-Engine: Platzhalter statt echter Sprache."
            if slot.load_seconds is not None:
                info["load_seconds"] = round(slot.load_seconds, 2)
        elif slot.state in ("unloaded", "loading"):
            if weights:
                info["state"] = "loading" if slot.state == "loading" else "available"
                info["ready"] = True
                info["message"] = "Gewichte gefunden; werden beim ersten Gebrauch geladen." if slot.state != "loading" else "Wird geladen …"
            else:
                msg, hint = missing_texts(kind)
                info.update(state="missing", message=msg, hint=hint)
        elif slot.state == "missing" and weights and slot.fail_sig != self._signature(kind):
            info.update(state="available", ready=True, message="Neue Gewichte gefunden; werden beim nächsten Gebrauch geladen.")
        return info

    def engine_features(self, kind: str) -> dict[str, Any]:
        inst = self._slots[kind].instance
        if kind == "tts":
            return {
                "sample_rate": int(getattr(inst, "sr", 22050)) if inst is not None else 22050,
                "pitch": bool(getattr(inst, "supports_pitch", True)),
            }
        return {"sample_rate": 16000}

    # -- Serialisierung der Inferenz
    @staticmethod
    def is_self_locking(engine: Any) -> bool:
        """Engines, die ihren Modell-Forward selbst serialisieren (z. B. der echte Recognizer), brauchen den globalen Lock nicht."""
        return bool(getattr(engine, "thread_safe", False) or hasattr(engine, "_model_lock"))

    @contextmanager
    def inference(self, engine: Any = None) -> Iterator[None]:
        """Serialisiert die Inferenz (torch nicht ungeschützt parallel); ``engine`` = benutzte Engine (optional)."""
        if engine is not None and self.is_self_locking(engine):
            yield
            return
        with self._infer_lock:
            yield

    @contextmanager
    def request_slot(self) -> Iterator[None]:
        """Begrenzt die Zahl wartender Inferenz-Anfragen (sonst :class:`ServerBusy`)."""
        with self._pending_lock:
            if self._pending >= self.max_pending:
                raise ServerBusy()
            self._pending += 1
        try:
            yield
        finally:
            with self._pending_lock:
                self._pending -= 1

    @property
    def pending(self) -> int:
        return self._pending
