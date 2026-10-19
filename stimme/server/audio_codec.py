"""Audio-Kodierung/-Dekodierung für den Server und die CLI.

* wav/pcm: ohne ffmpeg (soundfile bzw. rohe int16-Bytes)
* mp3/opus/flac: ffmpeg-Subprozess (Containerformat, kein gelerntes Wissen)
* Dekodierung: soundfile (libsndfile), Fallback ffmpeg nur für erkannte Mediencontainer
"""
from __future__ import annotations

import io
import math
import shutil
import subprocess
import tempfile
from functools import lru_cache
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

FORMATS = ("wav", "pcm", "mp3", "opus", "flac")
FFMPEG_FORMATS = ("mp3", "opus", "flac")
MEDIA_TYPES = {
    "wav": "audio/wav",
    "pcm": "audio/pcm",
    "mp3": "audio/mpeg",
    "opus": "audio/ogg; codecs=opus",
    "flac": "audio/flac",
}
FILE_SUFFIX = {"wav": ".wav", "pcm": ".pcm", "mp3": ".mp3", "opus": ".opus", "flac": ".flac"}

ENCODE_TIMEOUT_S = 120
DECODE_TIMEOUT_S = 180


class CodecError(Exception):
    """Basisklasse; ``str(e)`` ist eine deutsche, für Nutzer gedachte Meldung."""


class FFmpegMissing(CodecError):
    pass


class AudioDecodeError(CodecError):
    pass


class AudioTooLong(CodecError):
    def __init__(self, seconds: float, limit: float):
        self.seconds = seconds
        self.limit = limit
        super().__init__(
            f"Die Aufnahme ist zu lang ({seconds / 60:.1f} Minuten); erlaubt sind höchstens {limit / 60:.0f} Minuten."
        )


@lru_cache(maxsize=1)
def ffmpeg_path() -> str | None:
    return shutil.which("ffmpeg")


def ffmpeg_version() -> str | None:
    exe = ffmpeg_path()
    if not exe:
        return None
    try:
        out = subprocess.run([exe, "-version"], capture_output=True, timeout=10, check=False).stdout
        first = out.decode("utf-8", "replace").splitlines()[0]
        return first.replace("ffmpeg version ", "").split(" Copyright")[0]
    except (OSError, subprocess.SubprocessError, IndexError):
        return None


def to_pcm16(wav: np.ndarray) -> np.ndarray:
    """float [-1, 1] oder int16 -> int16 (gerundet, geclippt, NaN -> 0)."""
    wav = np.asarray(wav)
    if wav.dtype == np.int16:
        return wav
    x = np.nan_to_num(wav.astype(np.float64), nan=0.0, posinf=1.0, neginf=-1.0)
    return np.clip(np.rint(x * 32768.0), -32768, 32767).astype(np.int16)


def resample(wav: np.ndarray, orig_sr: int, target_sr: int) -> np.ndarray:
    """Polyphasen-Resampling (scipy), Ausgabe float32."""
    wav = np.asarray(wav, dtype=np.float32)
    if int(orig_sr) == int(target_sr) or wav.size == 0:
        return wav
    g = math.gcd(int(orig_sr), int(target_sr))
    out = signal.resample_poly(wav, int(target_sr) // g, int(orig_sr) // g)
    return out.astype(np.float32)


class StreamResampler:
    """Zustandsbehaftetes Resampling für Chunk-Streams (Überlappung statt Kantenartefakten an Chunk-Grenzen).

    Gibt erst Ausgabewerte aus, deren Filterfenster vollständig bekannt ist (Verzögerung wenige Millisekunden).
    """

    def __init__(self, orig_sr: int, target_sr: int):
        g = math.gcd(int(orig_sr), int(target_sr))
        self.up, self.down = int(target_sr) // g, int(orig_sr) // g
        half = 10 * max(self.up, self.down)  # Halbfilterlänge von resample_poly (Standardfenster)
        self.margin = -(-half // self.up) + 2
        self._buf = np.zeros(0, np.float32)
        self._buf_start = 0  # globaler Eingangsindex von _buf[0]; immer Vielfaches von ``down``
        self._emitted = 0  # global ausgegebene Ausgabewerte
        self.identity = self.up == self.down

    def process(self, x: np.ndarray) -> np.ndarray:
        x = np.asarray(x, dtype=np.float32)
        if self.identity:
            return x
        self._buf = np.concatenate([self._buf, x])
        total_in = self._buf_start + len(self._buf)
        valid_end = max(0, (total_in - self.margin) * self.up // self.down)
        if valid_end <= self._emitted:
            return np.zeros(0, np.float32)
        y = signal.resample_poly(self._buf, self.up, self.down)
        base = self._buf_start // self.down * self.up
        out = y[self._emitted - base: valid_end - base].astype(np.float32)
        self._emitted = valid_end
        next_in = self._emitted * self.down // self.up
        new_start = max(self._buf_start, (next_in - self.margin) // self.down * self.down)
        self._buf = self._buf[new_start - self._buf_start:]
        self._buf_start = new_start
        return out


def _ffmpeg_encode(pcm: bytes, sr: int, fmt: str) -> bytes:
    exe = ffmpeg_path()
    if exe is None:
        raise FFmpegMissing(
            f"Für das Format „{fmt}“ wird ffmpeg benötigt, es ist auf dem Server aber nicht installiert. "
            "Die Formate wav und pcm funktionieren auch ohne ffmpeg."
        )
    if fmt == "mp3":
        codec = ["-c:a", "libmp3lame", "-b:a", "96k", "-f", "mp3"]
    elif fmt == "opus":
        codec = ["-ar", "24000", "-c:a", "libopus", "-b:a", "48k", "-application", "voip", "-f", "ogg"]
    elif fmt == "flac":
        codec = ["-c:a", "flac", "-f", "flac"]
    else:  # pragma: no cover - vom Aufrufer ausgeschlossen
        raise ValueError(fmt)
    cmd = [exe, "-hide_banner", "-loglevel", "error", "-nostdin",
           "-f", "s16le", "-ar", str(int(sr)), "-ac", "1", "-i", "pipe:0", *codec, "pipe:1"]
    try:
        res = subprocess.run(cmd, input=pcm, capture_output=True, timeout=ENCODE_TIMEOUT_S, check=False)
    except subprocess.TimeoutExpired as exc:
        raise CodecError("Die Kodierung hat zu lange gedauert und wurde abgebrochen.") from exc
    except OSError as exc:
        raise FFmpegMissing("ffmpeg konnte nicht gestartet werden.") from exc
    if res.returncode != 0 or not res.stdout:
        detail = res.stderr.decode("utf-8", "replace").strip()[:300]
        raise CodecError(f"Die Kodierung nach {fmt} ist fehlgeschlagen ({detail or 'unbekannter Fehler'}).")
    return res.stdout


def encode_audio(wav: np.ndarray, sr: int, fmt: str) -> tuple[bytes, str]:
    """Kodiert Mono-Audio. Rückgabe ``(bytes, media_type)``. ``fmt`` in :data:`FORMATS`."""
    fmt = fmt.lower()
    if fmt not in FORMATS:
        raise CodecError(f"Unbekanntes Format „{fmt}“. Erlaubt: {', '.join(FORMATS)}.")
    pcm = to_pcm16(wav)
    if fmt == "pcm":
        return pcm.astype("<i2").tobytes(), MEDIA_TYPES[fmt]
    if fmt == "wav":
        buf = io.BytesIO()
        sf.write(buf, pcm, int(sr), subtype="PCM_16", format="WAV")
        return buf.getvalue(), MEDIA_TYPES[fmt]
    return _ffmpeg_encode(pcm.astype("<i2").tobytes(), int(sr), fmt), MEDIA_TYPES[fmt]


# --------------------------------------------------------------------------- Dekodierung

_MAGIC_PREFIXES = (b"RIFF", b"fLaC", b"OggS", b"ID3", b"FORM", b"#!AMR", b"\x1aE\xdf\xa3", b"\x30\x26\xb2\x75", b".snd", b"caff")


def _looks_like_media(data: bytes) -> bool:
    """Grobe Erkennung bekannter Audio-/Videocontainer, damit ffmpeg keine beliebigen Textdateien (Playlists) bekommt."""
    head = data[:16]
    if head.startswith(_MAGIC_PREFIXES) or head[4:8] == b"ftyp":
        return True
    # MPEG-Audio-/ADTS-Synchronwort (11 Bit gesetzt)
    return len(head) >= 2 and head[0] == 0xFF and (head[1] & 0xE0) == 0xE0


def _decode_soundfile(data: bytes, target_sr: int, max_seconds: float | None) -> tuple[np.ndarray, float]:
    with sf.SoundFile(io.BytesIO(data)) as f:
        sr, frames = int(f.samplerate), int(f.frames)
        if sr <= 0:
            raise AudioDecodeError("Die Datei hat eine ungültige Abtastrate.")
        # Streaming-FLAC/Ogg ohne Längenangabe melden 0 oder Unsinn (2^63-1): dann zählt nur die Prüfung beim Lesen
        if 0 < frames < (1 << 40) and max_seconds is not None and frames / sr > max_seconds:
            raise AudioTooLong(frames / sr, max_seconds)
        parts: list[np.ndarray] = []
        total = 0
        block = sr * 10
        while True:
            chunk = f.read(block, dtype="float32", always_2d=True)
            if chunk.shape[0] == 0:
                break
            total += chunk.shape[0]
            if max_seconds is not None and total / sr > max_seconds:
                raise AudioTooLong(total / sr, max_seconds)
            parts.append(chunk[:, 0].copy() if chunk.shape[1] == 1 else chunk.mean(axis=1, dtype=np.float64).astype(np.float32))
    if total == 0:
        raise AudioDecodeError("Die Datei enthält kein Audio.")
    wav = np.concatenate(parts)
    return resample(wav, sr, target_sr), total / sr


def _decode_ffmpeg(data: bytes, target_sr: int, max_seconds: float | None) -> tuple[np.ndarray, float]:
    exe = ffmpeg_path()
    if exe is None or not _looks_like_media(data):
        raise AudioDecodeError(
            "Die Audiodatei konnte nicht gelesen werden. Unterstützt werden u. a. WAV, FLAC, OGG/Opus, MP3 "
            "(M4A/WebM zusätzlich, wenn ffmpeg installiert ist)."
        )
    with tempfile.TemporaryDirectory(prefix="stimme-dec-") as tmp:
        src = Path(tmp) / "input.bin"
        src.write_bytes(data)
        cmd = [exe, "-hide_banner", "-loglevel", "error", "-nostdin", "-protocol_whitelist", "file",
               "-i", str(src), "-vn", "-sn", "-dn", "-ac", "1", "-ar", str(int(target_sr)), "-f", "f32le"]
        if max_seconds is not None:
            cmd += ["-t", str(max_seconds + 1.0)]
        cmd.append("pipe:1")
        try:
            res = subprocess.run(cmd, capture_output=True, timeout=DECODE_TIMEOUT_S, check=False)
        except subprocess.TimeoutExpired as exc:
            raise AudioDecodeError("Die Dekodierung hat zu lange gedauert und wurde abgebrochen.") from exc
        except OSError as exc:
            raise AudioDecodeError("ffmpeg konnte nicht gestartet werden.") from exc
    if res.returncode != 0 or len(res.stdout) < 4:
        raise AudioDecodeError("Die Audiodatei konnte nicht gelesen werden (kein gültiges Audioformat).")
    wav = np.frombuffer(res.stdout[: len(res.stdout) // 4 * 4], dtype="<f4").astype(np.float32)
    dur = wav.size / target_sr
    if max_seconds is not None and dur > max_seconds:
        raise AudioTooLong(dur, max_seconds)
    return wav, dur


def decode_audio(data: bytes, *, target_sr: int = 16000, max_seconds: float | None = None) -> tuple[np.ndarray, float]:
    """Dekodiert beliebiges Audio zu float32-Mono bei ``target_sr``. Rückgabe ``(wav, dauer_s)``.

    Wirft :class:`AudioDecodeError` bzw. :class:`AudioTooLong` (deutsche Meldungen).
    """
    if not data:
        raise AudioDecodeError("Die Datei ist leer.")
    try:
        return _decode_soundfile(data, target_sr, max_seconds)
    except (AudioTooLong, AudioDecodeError):
        raise
    except Exception:  # libsndfile kennt das Format nicht o. ä. -> ffmpeg versuchen
        return _decode_ffmpeg(data, target_sr, max_seconds)
