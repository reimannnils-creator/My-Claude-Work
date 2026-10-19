"""Audio-Ein-/Ausgabe: Laden (Pfad oder Bytes), Mono-Mix, Resampling, 16-bit-WAV schreiben.

Alles ohne gelernte Komponenten: ``soundfile`` (libsndfile) dekodiert WAV/FLAC/OGG-Vorbis/Opus/MP3,
das Resampling ist ein Polyphasen-FIR (``scipy.signal.resample_poly``) mit exaktem ggT-Verhältnis.
PCM16 <-> float: ``float = int16 / 32768`` (wie libsndfile), Rückweg mit Rundung und Clipping.
"""
from __future__ import annotations

import io
import math
import shutil
import subprocess
from functools import lru_cache
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

PathOrBytes = str | Path | bytes | bytearray | memoryview | io.IOBase

# Resampling-Filter: Kaiser-Fenster, lange Tiefpass-Kerbe (Sperrdämpfung ~ 70 dB), Grenzfrequenz knapp unter Nyquist
_KAISER_BETA = 9.0
_HALF_LEN_FACTOR = 64  # Halblänge des Prototyp-Filters = Faktor * max(up, down) Taps
_CUTOFF_FACTOR = 0.98  # -6 dB bei 98 % der neuen Nyquist-Frequenz


def pcm16_to_float(x: np.ndarray) -> np.ndarray:
    """int16 -> float32 in [-1, 1) (Skalierung 1/32768, exakt umkehrbar)."""
    return np.asarray(x, dtype=np.int16).astype(np.float32) * np.float32(1.0 / 32768.0)


def float_to_pcm16(x: np.ndarray) -> np.ndarray:
    """float [-1, 1] -> int16 (Skalierung 32768, gerundet, auf [-32768, 32767] begrenzt)."""
    y = np.asarray(x, dtype=np.float64) * 32768.0
    return np.clip(np.rint(y), -32768, 32767).astype(np.int16)


@lru_cache(maxsize=32)
def _resample_filter(up: int, down: int) -> np.ndarray:
    """Prototyp-Tiefpass (Gleichanteil-Verstärkung 1) für ``resample_poly``.

    Die Skalierung mit ``up`` übernimmt ``resample_poly`` selbst (auch für übergebene FIR-Koeffizienten) - hier nicht vorwegnehmen.
    """
    half_len = _HALF_LEN_FACTOR * max(up, down)
    cutoff = _CUTOFF_FACTOR / max(up, down)
    return signal.firwin(2 * half_len + 1, cutoff, window=("kaiser", _KAISER_BETA)).astype(np.float64)


def resample(wav: np.ndarray, orig_sr: int, target_sr: int) -> np.ndarray:
    """Resampling ``orig_sr -> target_sr`` per Polyphasen-FIR; Ausgabelänge ``ceil(n * target / orig)``."""
    wav = np.asarray(wav, dtype=np.float32)
    if int(orig_sr) == int(target_sr):
        return wav
    if wav.size == 0:
        return wav
    g = math.gcd(int(orig_sr), int(target_sr))
    up, down = int(target_sr) // g, int(orig_sr) // g
    out = signal.resample_poly(wav.astype(np.float64), up, down, window=_resample_filter(up, down))
    return out.astype(np.float32)


def _decode_ffmpeg(data: bytes) -> tuple[np.ndarray, int]:
    """Notfall-Dekodierung über ffmpeg (nur Containerformat; Ausgabe: float32-WAV in Originalrate, mehrkanalig)."""
    exe = shutil.which("ffmpeg")
    if exe is None:
        raise RuntimeError("Audio konnte nicht dekodiert werden (soundfile fehlgeschlagen, ffmpeg nicht gefunden)")
    cmd = [exe, "-v", "error", "-i", "pipe:0", "-f", "wav", "-acodec", "pcm_f32le", "pipe:1"]
    res = subprocess.run(cmd, input=data, capture_output=True, check=False)
    if res.returncode != 0 or not res.stdout:
        raise RuntimeError("ffmpeg-Dekodierung fehlgeschlagen: " + res.stderr.decode("utf-8", "replace")[:200])
    out, sr = sf.read(io.BytesIO(res.stdout), dtype="float32", always_2d=True)
    return out, sr


def load_audio(path_or_bytes: PathOrBytes, sr: int | None = None) -> tuple[np.ndarray, int]:
    """Lädt Audio (WAV/FLAC/OGG/Opus/MP3) als float32-Mono in [-1, 1].

    ``path_or_bytes``: Dateipfad, Bytes oder Dateiobjekt. Mehrkanal wird per Mittelwert zu Mono gemischt.
    ``sr``: Zielrate (Resampling per ``resample_poly``); ``None`` behält die Originalrate.
    Rückgabe: ``(wav, samplerate)``.
    """
    src: str | Path | io.IOBase
    raw: bytes | None = None
    if isinstance(path_or_bytes, (bytes, bytearray, memoryview)):
        raw = bytes(path_or_bytes)
        src = io.BytesIO(raw)
    else:
        src = path_or_bytes
    try:
        data, file_sr = sf.read(src, dtype="float32", always_2d=True)
    except (RuntimeError, sf.LibsndfileError):
        if raw is None:
            with open(src, "rb") as f:  # type: ignore[arg-type]
                raw = f.read()
        data, file_sr = _decode_ffmpeg(raw)
    wav = data[:, 0] if data.shape[1] == 1 else data.mean(axis=1, dtype=np.float64).astype(np.float32)
    wav = np.ascontiguousarray(wav, dtype=np.float32)
    if sr is not None and int(sr) != int(file_sr):
        wav = resample(wav, int(file_sr), int(sr))
        file_sr = int(sr)
    return wav, int(file_sr)


def save_wav(path: str | Path, wav: np.ndarray, sr: int) -> None:
    """Schreibt Mono-WAV als 16-bit-PCM. ``wav``: float in [-1, 1] (wird geclippt) oder int16 (unverändert)."""
    wav = np.asarray(wav)
    pcm = wav if wav.dtype == np.int16 else float_to_pcm16(wav)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(path), pcm, int(sr), subtype="PCM_16", format="WAV")


def to_wav_bytes(wav: np.ndarray, sr: int) -> bytes:
    """Wie ``save_wav``, aber als Bytes (für Server/Tests)."""
    wav = np.asarray(wav)
    pcm = wav if wav.dtype == np.int16 else float_to_pcm16(wav)
    buf = io.BytesIO()
    sf.write(buf, pcm, int(sr), subtype="PCM_16", format="WAV")
    return buf.getvalue()
