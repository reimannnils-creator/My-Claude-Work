"""STT-Merkmale: Log-Mel-Filterbank bei 16 kHz (ARCHITEKTUR.md §4) und uint8-Quantisierung.

Rechenweg (alles selbst implementiert, kein librosa/torchaudio):
Reflect-Padding n_fft//2 -> Hann-Fenster (win=400, mittig auf n_fft=512 aufgefüllt) -> rFFT ->
Leistungsspektrum |X|^2 -> Slaney-Mel-Filterbank (80 Dreiecke mit Spitzenwert 1, 20-7600 Hz) -> ln(max(x, 1e-6)).
Es gilt ``n_frames = len(wav) // hop + 1``.

Quantisierung: feste affine Abbildung auf uint8, ``q = round((x - Q_MIN) / Q_STEP)`` mit Clipping.
Die Konstanten sind fest (nicht datenabhängig) und stehen zusätzlich in ``stt/meta.json``.
"""
from __future__ import annotations

from functools import lru_cache

import numpy as np
import torch

from stimme.config import STT

# --- feste Quantisierungskonstanten (aus Reichweiten echter MLS-Merkmale gewählt, siehe docs/DATEN_STT.md) ---
Q_MIN = -14.0  # kleinster darstellbarer Log-Mel-Wert (ln 1e-6 = -13,8 liegt darin)
Q_STEP = 0.1  # Schrittweite; darstellbar bis Q_MIN + 255 * Q_STEP = 11,5
Q_MAX = Q_MIN + 255 * Q_STEP


def _hz_to_mel(f: np.ndarray) -> np.ndarray:
    """Slaney-Skala: linear bis 1 kHz, darüber logarithmisch."""
    f = np.asarray(f, dtype=np.float64)
    f_sp = 200.0 / 3.0
    mel = f / f_sp
    min_log_hz = 1000.0
    min_log_mel = min_log_hz / f_sp
    logstep = np.log(6.4) / 27.0
    return np.where(f >= min_log_hz, min_log_mel + np.log(np.maximum(f, 1e-9) / min_log_hz) / logstep, mel)


def _mel_to_hz(m: np.ndarray) -> np.ndarray:
    m = np.asarray(m, dtype=np.float64)
    f_sp = 200.0 / 3.0
    hz = m * f_sp
    min_log_hz = 1000.0
    min_log_mel = min_log_hz / f_sp
    logstep = np.log(6.4) / 27.0
    return np.where(m >= min_log_mel, min_log_hz * np.exp(logstep * (m - min_log_mel)), hz)


def mel_filterbank(
    sr: int = STT.sr, n_fft: int = STT.n_fft, n_mels: int = STT.n_mels, fmin: float = STT.fmin, fmax: float = STT.fmax
) -> np.ndarray:
    """Dreiecks-Filterbank ``[n_mels, n_fft//2+1]`` (float64), Slaney-Mel-Skala, Spitzenwert 1 (keine Flächennormierung:
    hält Log-Werte höher über dem 1e-6-Floor)."""
    freqs = np.linspace(0.0, sr / 2.0, n_fft // 2 + 1)
    pts = _mel_to_hz(np.linspace(_hz_to_mel(fmin), _hz_to_mel(fmax), n_mels + 2))
    lo, ctr, hi = pts[:-2, None], pts[1:-1, None], pts[2:, None]
    up = (freqs[None, :] - lo) / (ctr - lo)
    down = (hi - freqs[None, :]) / (hi - ctr)
    fb = np.maximum(0.0, np.minimum(up, down))
    return fb


@lru_cache(maxsize=1)
def _consts() -> tuple[torch.Tensor, torch.Tensor]:
    window = torch.hann_window(STT.win, periodic=True, dtype=torch.float32)
    fb = torch.from_numpy(mel_filterbank()).to(torch.float32).T.contiguous()  # [n_bins, n_mels]
    return window, fb


def _as_float_tensor(wav: np.ndarray | torch.Tensor) -> torch.Tensor:
    if isinstance(wav, np.ndarray):
        if wav.dtype == np.int16:  # PCM16 -> [-1, 1]
            wav = wav.astype(np.float32) / 32768.0
        return torch.from_numpy(np.ascontiguousarray(wav, dtype=np.float32))
    return wav.detach().to(torch.float32)


def stt_fbank(wav: np.ndarray | torch.Tensor) -> torch.Tensor:
    """Log-Mel ``[n_frames, 80]`` (float32) für ``wav`` bei 16 kHz (float32 in [-1, 1]).

    Eine 2-D-Eingabe ``[B, L]`` ergibt ``[B, n_frames, 80]`` (gleich lange Signale).
    """
    x = _as_float_tensor(wav)
    batched = x.ndim == 2
    if x.ndim == 1:
        x = x[None]
    if x.ndim != 2:
        raise ValueError(f"wav muss 1-D oder 2-D sein, bekam {tuple(x.shape)}")
    window, fb = _consts()
    n_pad = STT.n_fft // 2
    n = x.shape[1]
    if n == 0:
        x = torch.zeros(x.shape[0], 1)
        n = 0
    if x.shape[1] > n_pad:
        xp = torch.nn.functional.pad(x[:, None, :], (n_pad, n_pad), mode="reflect")[:, 0, :]
    else:  # zu kurz für torch-Reflect: numpy wiederholt die Spiegelung
        xp = torch.from_numpy(np.pad(x.numpy(), ((0, 0), (n_pad, n_pad)), mode="reflect" if x.shape[1] > 1 else "edge"))
    spec = torch.stft(
        xp, n_fft=STT.n_fft, hop_length=STT.hop, win_length=STT.win, window=window, center=False, return_complex=True
    )  # [B, n_bins, T]
    power = spec.real.square() + spec.imag.square()
    mel = torch.matmul(power.transpose(1, 2), fb)  # [B, T, n_mels]
    out = torch.log(torch.clamp(mel, min=STT.log_floor))
    n_frames = n // STT.hop + 1
    out = out[:, :n_frames]
    return out if batched else out[0]


def stt_fbank_batch(wavs: list[np.ndarray | torch.Tensor]) -> list[torch.Tensor]:
    """Bequeme Schleife über Signale unterschiedlicher Länge (Ergebnis je Signal ``[n_frames_i, 80]``)."""
    return [stt_fbank(w) for w in wavs]


def n_frames_for(n_samples: int) -> int:
    return n_samples // STT.hop + 1


def quantize_fbank(logmel: np.ndarray | torch.Tensor) -> np.ndarray:
    """Float-Log-Mel -> uint8 (feste Skalierung, Clipping an den Rändern)."""
    x = logmel.detach().cpu().numpy() if isinstance(logmel, torch.Tensor) else np.asarray(logmel)
    q = np.rint((x.astype(np.float32) - Q_MIN) / Q_STEP)
    return np.clip(q, 0, 255).astype(np.uint8)


def dequantize_fbank(q: np.ndarray | torch.Tensor) -> torch.Tensor:
    """uint8 -> float32-Tensor in Log-Mel-Einheiten."""
    if isinstance(q, np.ndarray):  # astype kopiert -> auch für schreibgeschützte Memmaps ohne Warnung
        return torch.from_numpy(q.astype(np.float32)) * Q_STEP + Q_MIN
    return q.to(torch.float32) * Q_STEP + Q_MIN


def quant_meta() -> dict:
    """Skalierungskonstanten für ``stt/meta.json``."""
    return {"dtype": "uint8", "q_min": Q_MIN, "q_step": Q_STEP, "q_max": Q_MAX, "formula": "x = q * q_step + q_min"}
