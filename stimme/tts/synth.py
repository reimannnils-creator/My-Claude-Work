"""Synthesizer: Text -> Wellenform (float32, mono, 22050 Hz).

Ablauf je Eingabe: Absätze -> ``normalize`` -> Sätze/Klauseln (``textsplit``, max. ~25 Wörter) -> g2p/IDs (``wrap_ids``) ->
Akustikmodell (Log-Mel) -> Vokoder -> je Chunk: DC entfernen, Randstille wegschneiden, Lautheit normieren (RMS-Ziel,
Peak-Grenze ohne Clipping), kurze Fades -> Zusammensetzen mit Pausen aus der Interpunktion (Satzende ~380 ms, Komma ~170 ms,
Absatz ~800 ms), vorn/hinten je ~80 ms Stille. ``stream`` liefert dieselben Stücke einzeln (Konkatenation == ``synthesize``).
"""
from __future__ import annotations

import time
import zlib
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Iterator

import numpy as np
import torch
from scipy import signal

from stimme import config as C
from stimme.tts import textsplit as TS

SR = C.TTS.sr
HOP = C.TTS.hop


class ModelNotFoundError(FileNotFoundError):
    """Gewichte fehlen (Akustikmodell oder Vokoder)."""


# Livelier prosody, chosen by listening tests (less monotone, less robotic) – German voice
NATURAL_PRESET = dict(dur_noise=0.15, pitch_noise=0.3, pitch_scale=1.35, energy_scale=1.3)
# Per-language presets. English: calibrated against data statistics with scripts/calibrate_prosody.py (docs/TTS_ENGLISH.md), NOT by listening:
# pitch_scale/pitch_noise -> F0 std 4.05 st and delta-std 1.2 st of the recordings; energy_scale -> energy contrast of the recordings;
# speed_scale 0.96 -> total duration of the recordings (the duration predictor is ~4 % too fast, geometric-mean bias).
NATURAL_PRESETS = {"de": NATURAL_PRESET, "en": dict(dur_noise=0.15, pitch_noise=0.3, pitch_scale=1.4, energy_scale=1.15, speed_scale=0.96)}
LANG_DIRS = {"de": "tts", "en": "tts_en"}


@dataclass
class SynthOptions:
    target_rms_dbfs: float = -23.0  # RMS über aktive (nicht stille) Frames
    peak_limit: float = 0.95  # Spitzenwert nach der Lautheitsnormierung (kein Clipping)
    lead_ms: int = 80  # Stille am Anfang
    trail_ms: int = 80  # Stille am Ende
    fade_ms: float = 6.0  # Halb-Cosinus-Fade an jedem Chunk-Rand
    trim_db: float = -45.0  # Frames unter (Maximum - 45 dB) gelten als Stille
    max_words: int = 25
    first_max_words: int | None = 14  # kurzer erster Chunk -> geringe Latenz bis zum ersten Audio
    dur_noise: float = 0.0  # Prosodie-Rauschen (siehe AcousticModel.infer)
    pitch_noise: float = 0.0
    energy_noise: float = 0.0
    pitch_scale: float = 1.0  # >1 dehnt den Tonhöhenverlauf (lebendiger, weniger monoton)
    energy_scale: float = 1.0  # >1 verstärkt den Lautstärkekontrast
    speed_scale: float = 1.0  # Tempo-Kalibrierung des Akustikmodells (<1 = langsamer); wirkt nur auf die Frame-Dauern, nicht auf die Pausen
    brightness_db: float = 0.0  # Höhenanhebung (High-Shelf) ab brightness_hz; >0 = heller
    brightness_hz: float = 2500.0
    am_bf16: bool = False
    pauses: dict = field(default_factory=lambda: dict(TS.PAUSE_MS))


# --------------------------------------------------------------------------------------------------
# Signalverarbeitung je Chunk
# --------------------------------------------------------------------------------------------------
def remove_dc(wav: np.ndarray, sr: int = SR, cutoff_hz: float = 20.0) -> np.ndarray:
    """Mittelwert abziehen und sanft hochpassfiltern (Butterworth 2. Ordnung, nullphasig)."""
    if len(wav) == 0:
        return wav
    wav = wav - wav.mean()
    sos = signal.butter(2, cutoff_hz / (sr / 2), btype="highpass", output="sos")
    if len(wav) > 3 * (2 * sos.shape[0] + 1) + 8:
        wav = signal.sosfiltfilt(sos, wav)
    return wav.astype(np.float32)


def high_shelf(wav: np.ndarray, sr: int, fc_hz: float, gain_db: float) -> np.ndarray:
    """Höhenanhebung: das Signal oberhalb ``fc_hz`` (Butterworth 2. Ordnung, nullphasig) wird um ``gain_db`` verstärkt addiert."""
    if len(wav) < 64:
        return wav
    sos = signal.butter(2, fc_hz / (sr / 2), btype="highpass", output="sos")
    high = signal.sosfiltfilt(sos, wav) if len(wav) > 3 * (2 * sos.shape[0] + 1) + 8 else 0.0
    return (wav + (10 ** (gain_db / 20) - 1.0) * high).astype(np.float32)


def trim_silence(wav: np.ndarray, thresh_db: float = -45.0, hop: int = 110) -> np.ndarray:
    """Schneidet Anfangs-/Endstille ab (Schwelle relativ zum lautesten 5-ms-Frame); rein stille Eingabe -> leeres Array."""
    n = len(wav) // hop
    if n == 0:
        return wav[:0]
    rms = np.sqrt(np.mean(wav[: n * hop].reshape(n, hop) ** 2, axis=1))
    ref = float(rms.max())
    if ref < 1e-7:
        return wav[:0]
    idx = np.nonzero(rms > ref * 10 ** (thresh_db / 20))[0]
    return wav[idx[0] * hop : min(len(wav), (idx[-1] + 1) * hop)]


def normalize_loudness(wav: np.ndarray, target_dbfs: float, peak_limit: float, thresh_db: float = -45.0, hop: int = 110) -> np.ndarray:
    """RMS (über aktive Frames) auf ``target_dbfs``; die Verstärkung wird so begrenzt, dass der Spitzenwert ``peak_limit`` nicht übersteigt."""
    n = len(wav) // hop
    if n == 0:
        return wav
    fr = wav[: n * hop].reshape(n, hop)
    rms = np.sqrt(np.mean(fr ** 2, axis=1))
    ref = float(rms.max())
    if ref < 1e-7:
        return wav
    active = rms > ref * 10 ** (thresh_db / 20)
    act_rms = float(np.sqrt(np.mean(fr[active] ** 2)))
    gain = 10 ** (target_dbfs / 20) / max(act_rms, 1e-9)
    peak = float(np.abs(wav).max())
    gain = min(gain, peak_limit / max(peak, 1e-9))
    return (wav * gain).astype(np.float32)


def fade_edges(wav: np.ndarray, fade_samples: int) -> np.ndarray:
    n = min(fade_samples, len(wav) // 2)
    if n <= 0:
        return wav
    ramp = (0.5 - 0.5 * np.cos(np.pi * (np.arange(n) + 0.5) / n)).astype(np.float32)
    wav = wav.copy()
    wav[:n] *= ramp
    wav[-n:] *= ramp[::-1]
    return wav


# --------------------------------------------------------------------------------------------------
# Text-Frontend-Anbindung
# --------------------------------------------------------------------------------------------------
def _default_normalize(lang: str = "de") -> Callable[[str], str]:
    try:
        from stimme.text.frontend import get_frontend

        return get_frontend(lang).normalize
    except Exception:  # noqa: BLE001
        return lambda s: s


def _default_ids_fn(lang: str = "de") -> Callable[[str], list[int]]:
    """Normalisierten Text -> Symbol-IDs (ohne zweite Normalisierung, ohne <sp>-Rahmen)."""
    try:
        from stimme.text.frontend import get_frontend

        return get_frontend(lang).encode_normalized
    except Exception as e:  # noqa: BLE001
        raise RuntimeError(f"Text frontend for {lang!r} not available: {e}") from e


def _wrap(ids: list[int], sp: int = 2) -> list[int]:
    return [sp] + [int(i) for i in ids] + [sp]  # <sp> = ID 2 in beiden Sprachen (siehe stimme.text.frontend)


# --------------------------------------------------------------------------------------------------
# Synthesizer
# --------------------------------------------------------------------------------------------------
class Synthesizer:
    sr = SR

    def __init__(self, am, vocoder, options: SynthOptions | None = None, normalize: Callable[[str], str] | None = None,
                 ids_fn: Callable[[str], list[int]] | None = None, lang: str = "de"):
        self.lang = lang
        self.am = am.eval()
        self.vocoder = vocoder
        self.opt = options or SynthOptions()
        self._normalize = normalize
        self._ids_fn = ids_fn
        self.last_timing: dict[str, float] = {}

    # -- Konstruktion ------------------------------------------------------------------------------
    @classmethod
    def from_components(cls, am, vocoder, **kw) -> "Synthesizer":
        """Aus fertigen Komponenten (z. B. zufällig initialisiertes Modell + Griffin-Lim für Plumbing-Tests)."""
        opt_keys = SynthOptions.__dataclass_fields__.keys()
        opts = SynthOptions(**{k: kw.pop(k) for k in list(kw) if k in opt_keys})
        return cls(am, vocoder, opts, **kw)

    @classmethod
    def load(cls, model_dir: str | Path | None = None, vocoder: str = "auto", device: str = "cpu", preset: str | None = "natural",
             lang: str | None = None, **opts) -> "Synthesizer":
        """Loads ``<model_dir>/am.pt`` plus a vocoder. Missing weights -> ``ModelNotFoundError``.

        ``lang`` selects the voice language: ``"de"`` (default, ``MODELS/tts``) or ``"en"`` (``MODELS/tts_en``). With an explicit
        ``model_dir`` and no ``lang`` the language is read from the acoustic model's metadata (``meta["lang"]``, default ``"de"``).

        ``vocoder="auto"`` prefers the source-filter vocoder (``vocoder_sf.pt``) and falls back to ``vocoder.pt``.
        ``preset="natural"`` enables the livelier prosody (duration/pitch noise, wider pitch contour); explicit ``opts`` win,
        ``preset=None`` gives the neutral deterministic model output."""
        from stimme.tts.model import load_acoustic_model
        from stimme.tts.vocoder import GriffinLimVocoder, load_vocoder

        if lang is not None and lang not in LANG_DIRS:
            raise ValueError(f"lang must be one of {sorted(LANG_DIRS)}, got {lang!r}")
        d = Path(model_dir) if model_dir is not None else C.MODELS / LANG_DIRS[lang or "de"]
        am_path = d / "am.pt"
        if not am_path.is_file():
            raise ModelNotFoundError(
                f"Kein Akustikmodell gefunden: {am_path}. Zuerst trainieren und exportieren: "
                "python -m stimme.tts.train_am --config configs/tts_am_main.json --run am_main --threads 2 --max-hours 5; "
                "python -m stimme.tts.train_am export --run am_main"
                + (" (English: docs/TTS_ENGLISH.md)" if lang == "en" else "")
            )
        am = load_acoustic_model(am_path, device)
        lang = lang or am.meta.get("lang", "de")
        if vocoder == "auto":
            vocoder = "sf" if (d / "vocoder_sf.pt").is_file() else "neural"
        if preset == "natural":
            opts = {**NATURAL_PRESETS.get(lang, NATURAL_PRESET), **opts}
        elif preset is not None:
            raise ValueError("preset must be 'natural' or None")
        if vocoder == "griffinlim":
            voc = GriffinLimVocoder()
        elif vocoder in ("neural", "sf"):
            v_path = d / ("vocoder_sf.pt" if vocoder == "sf" else "vocoder.pt")
            try:
                voc = load_vocoder(v_path, device, allow_fallback=False)
            except FileNotFoundError as e:
                raise ModelNotFoundError(
                    f"Kein neuronaler Vokoder gefunden: {v_path}. Trainieren (python -m stimme.tts.train_vocoder ...) "
                    "oder mit vocoder='griffinlim' den Notfall-Fallback benutzen."
                ) from e
        else:
            raise ValueError("vocoder muss 'neural', 'sf' (Quelle-Filter, models/tts/vocoder_sf.pt) oder 'griffinlim' sein")
        return cls(am, voc, SynthOptions(**opts), lang=lang)

    # -- Text -> Chunks ----------------------------------------------------------------------------
    @property
    def normalize(self) -> Callable[[str], str]:
        if self._normalize is None:
            self._normalize = _default_normalize(self.lang)
        return self._normalize

    @property
    def ids_fn(self) -> Callable[[str], list[int]]:
        if self._ids_fn is None:
            self._ids_fn = _default_ids_fn(self.lang)
        return self._ids_fn

    def plan(self, text: str) -> list[TS.Chunk]:
        # Eingaben ohne Schlusszeichen bekommen einen Punkt (sonst fällt die Prosodie am Ende nicht ab)
        if isinstance(text, str):
            text = text.rstrip()
            if text and text[-1].isalnum():
                text += "."
        return TS.plan_text(text, self.normalize, self.opt.max_words, self.opt.first_max_words)

    # -- Bausteine ---------------------------------------------------------------------------------
    def text_to_mel(self, chunk_text: str, speed: float = 1.0, pitch_shift: float = 0.0, seed: int | None = None,
                    return_aux: bool = False):
        """Ein bereits normalisierter Chunk -> rohe Log-Mel ``[T, 80]`` (``return_aux``: ``(mel, aux)`` mit ``aux['f0_hz']`` [T],
        enthält ``pitch_shift``/``pitch_scale``/``pitch_noise``)."""
        ids = torch.tensor([_wrap(self.ids_fn(chunk_text))], dtype=torch.long)
        o = self.opt
        if seed is None and (o.dur_noise > 0 or o.pitch_noise > 0 or o.energy_noise > 0):
            seed = zlib.crc32(chunk_text.encode("utf-8"))  # same text -> same prosody (reproducible, stream == synthesize)
        kw = dict(speed=speed * o.speed_scale, pitch_shift=pitch_shift, dur_noise=o.dur_noise, pitch_noise=o.pitch_noise,
                  energy_noise=o.energy_noise, seed=seed, pitch_scale=o.pitch_scale, energy_scale=o.energy_scale)
        if return_aux:
            kw["return_aux"] = True
        if o.am_bf16:
            with torch.autocast("cpu", dtype=torch.bfloat16):
                return self.am.infer(ids, **kw)
        return self.am.infer(ids, **kw)

    def _chunk_wave(self, chunk: TS.Chunk, speed: float, pitch_shift: float) -> np.ndarray:
        t0 = time.perf_counter()
        needs_f0 = bool(getattr(self.vocoder, "needs_f0", False))  # Quelle-Filter-Vokoder: F0 des Akustikmodells durchreichen
        if needs_f0:
            mel, aux = self.text_to_mel(chunk.text, speed, pitch_shift, return_aux=True)
        else:
            mel, aux = self.text_to_mel(chunk.text, speed, pitch_shift), None
        t1 = time.perf_counter()
        if mel.shape[0] < 2:
            wav = np.zeros(0, np.float32)
        elif needs_f0:
            wav = np.asarray(self.vocoder.mel_to_wav(mel, f0=aux["f0_hz"]), dtype=np.float32)
        else:
            wav = np.asarray(self.vocoder.mel_to_wav(mel), dtype=np.float32)
        t2 = time.perf_counter()
        self.last_timing["am_s"] = self.last_timing.get("am_s", 0.0) + (t1 - t0)
        self.last_timing["vocoder_s"] = self.last_timing.get("vocoder_s", 0.0) + (t2 - t1)
        o = self.opt
        wav = np.nan_to_num(wav, nan=0.0, posinf=0.0, neginf=0.0)
        wav = remove_dc(wav, self.sr)
        if o.brightness_db:
            wav = high_shelf(wav, self.sr, o.brightness_hz, o.brightness_db)
        wav = trim_silence(wav, o.trim_db)
        wav = normalize_loudness(wav, o.target_rms_dbfs, o.peak_limit, o.trim_db)
        return fade_edges(wav, int(o.fade_ms * self.sr / 1000))

    def _ms(self, ms: float) -> int:
        return int(round(ms * self.sr / 1000))

    def pieces(self, text: str, speed: float = 1.0, pitch_shift: float = 0.0) -> Iterator[np.ndarray]:
        """Zusammenhängende Teilstücke (je Chunk: Stille davor [nur erstes], Sprache, Pause danach bzw. Endstille)."""
        speed = float(min(max(speed, 0.5), 2.0))
        pitch_shift = float(min(max(pitch_shift, -12.0), 12.0))
        self.last_timing = {"am_s": 0.0, "vocoder_s": 0.0, "audio_s": 0.0}
        chunks = self.plan(text) if isinstance(text, str) else []
        if not chunks:
            yield np.zeros(self._ms(100), np.float32)  # nichts Sprechbares: 0,1 s Stille, nie eine Ausnahme
            return
        for i, ch in enumerate(chunks):
            wav = self._chunk_wave(ch, speed, pitch_shift)
            last = i == len(chunks) - 1
            tail = self._ms(self.opt.trail_ms) if last else self._ms(ch.pause_ms / speed)
            parts = []
            if i == 0:
                parts.append(np.zeros(self._ms(self.opt.lead_ms), np.float32))
            parts += [wav, np.zeros(tail, np.float32)]
            piece = np.concatenate(parts).astype(np.float32)
            self.last_timing["audio_s"] += len(piece) / self.sr
            yield piece

    # -- Öffentliche API ---------------------------------------------------------------------------
    def synthesize(self, text: str, speed: float = 1.0, pitch_shift: float = 0.0) -> np.ndarray:
        """Text -> ``float32``-Mono bei 22050 Hz (Peak <= ``peak_limit``, kein Clipping)."""
        return np.concatenate(list(self.pieces(text, speed, pitch_shift))).astype(np.float32)

    def stream(self, text: str, speed: float = 1.0, pitch_shift: float = 0.0, **_kw) -> Iterator[np.ndarray]:
        """Satzweise Chunks (``np.float32``); die Konkatenation entspricht ``synthesize`` (gleiche Chunk-Planung)."""
        yield from self.pieces(text, speed, pitch_shift)

    def info(self) -> dict:
        return dict(sr=self.sr, am_params=sum(p.numel() for p in self.am.parameters()),
                    vocoder=type(self.vocoder).__name__, options=self.opt.__dict__)


def _main(argv: list[str] | None = None) -> int:
    import argparse
    import sys

    ap = argparse.ArgumentParser(prog="python -m stimme.tts.synth", description="Text -> WAV (22,05 kHz)")
    ap.add_argument("text", nargs="?", help="Text (sonst --file oder stdin)")
    ap.add_argument("--file", help="Textdatei (UTF-8)")
    ap.add_argument("-o", "--out", default="out.wav")
    ap.add_argument("--speed", type=float, default=1.0)
    ap.add_argument("--pitch", type=float, default=0.0, help="Tonhöhenverschiebung in Halbtönen")
    ap.add_argument("--vocoder", default="auto", choices=["auto", "neural", "sf", "griffinlim"], help="neural = models/tts/vocoder.pt, sf = Quelle-Filter (models/tts/vocoder_sf.pt)")
    ap.add_argument("--model-dir", default=None)
    ap.add_argument("--lang", choices=sorted(LANG_DIRS), default=None, help="voice language (de = models/tts, en = models/tts_en)")
    ap.add_argument("--prosody-noise", type=float, default=0.0, help="Rauschen auf Dauer/Pitch (z. B. 0.05) für lebendigere Prosodie")
    a = ap.parse_args(argv)
    text = a.text if a.text is not None else (Path(a.file).read_text(encoding="utf-8") if a.file else sys.stdin.read())
    try:
        syn = Synthesizer.load(a.model_dir, vocoder=a.vocoder, lang=a.lang, dur_noise=a.prosody_noise, pitch_noise=2 * a.prosody_noise)
    except ModelNotFoundError as e:
        print(f"Fehler: {e}", file=sys.stderr)
        return 2
    t0 = time.perf_counter()
    wav = syn.synthesize(text, a.speed, a.pitch)
    dt = time.perf_counter() - t0
    from stimme.audio.io import save_wav

    save_wav(a.out, wav, syn.sr)
    print(f"{a.out}: {len(wav) / syn.sr:.2f} s Audio in {dt:.2f} s (RTF {dt / max(len(wav) / syn.sr, 1e-9):.2f})")
    return 0


if __name__ == "__main__":
    raise SystemExit(_main())
