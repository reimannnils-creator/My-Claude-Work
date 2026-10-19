"""Audio output: WAV (stdlib only), OGG/MP3 via ffmpeg, and simple playback."""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
import tempfile
import wave

import numpy as np


def to_int16(x: np.ndarray) -> np.ndarray:
    return np.clip(np.round(np.asarray(x) * 32767.0), -32768, 32767).astype("<i2")


def write_wav(path: str, x: np.ndarray, sr: int) -> None:
    pcm = to_int16(x)
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def read_wav(path: str) -> tuple[np.ndarray, int]:
    with wave.open(path, "rb") as w:
        if w.getsampwidth() != 2:
            raise ValueError("nur 16-bit-WAV wird unterstützt")
        sr = w.getframerate()
        ch = w.getnchannels()
        raw = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float64) / 32768.0
    if ch > 1:
        raw = raw.reshape(-1, ch).mean(axis=1)
    return raw, sr


def save(path: str, x: np.ndarray, sr: int) -> str:
    """Write ``x`` to ``path``; the format follows the extension (.wav/.ogg/.mp3/.flac)."""
    ext = os.path.splitext(path)[1].lower()
    if ext in ("", ".wav"):
        write_wav(path if ext else path + ".wav", x, sr)
        return path if ext else path + ".wav"
    ffmpeg = shutil.which("ffmpeg")
    if ffmpeg is None:
        raise RuntimeError(f"Für {ext} wird ffmpeg benötigt (nicht gefunden). Nutze .wav.")
    codec = {".ogg": ["-c:a", "libvorbis", "-q:a", "5"], ".mp3": ["-c:a", "libmp3lame", "-q:a", "2"],
             ".flac": ["-c:a", "flac"], ".opus": ["-c:a", "libopus"]}.get(ext)
    if codec is None:
        raise ValueError(f"Unbekanntes Format {ext!r} (unterstützt: .wav .ogg .mp3 .flac .opus)")
    with tempfile.TemporaryDirectory() as d:
        tmp = os.path.join(d, "in.wav")
        write_wav(tmp, x, sr)
        subprocess.run([ffmpeg, "-y", "-loglevel", "error", "-i", tmp, *codec, path], check=True)
    return path


def play(x: np.ndarray, sr: int) -> bool:
    """Best-effort playback with whatever player the system has. Returns success."""
    with tempfile.TemporaryDirectory() as d:
        tmp = os.path.join(d, "v.wav")
        write_wav(tmp, x, sr)
        if sys.platform == "win32":
            import winsound
            winsound.PlaySound(tmp, winsound.SND_FILENAME)
            return True
        for cmd in (["afplay"], ["paplay"], ["aplay", "-q"], ["ffplay", "-nodisp", "-autoexit", "-loglevel", "quiet"],
                    ["play", "-q"]):
            if shutil.which(cmd[0]):
                subprocess.run([*cmd, tmp], check=False)
                return True
    return False
