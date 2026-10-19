"""TTS-Merkmale: Log-Mel nach ARCHITEKTUR.md §4 und Griffin-Lim als Fallback-Vokoder.

Rechenweg von ``tts_mel`` (alles selbst implementiert, kein librosa/torchaudio):
Reflect-Padding ``n_fft//2`` (= ``center=True``) -> periodisches Hann-Fenster (1024) -> rFFT ->
Betragsspektrum ``sqrt(re^2 + im^2 + 1e-9)`` -> Slaney-Mel-Filterbank (80 Dreiecke, Flächennormierung "slaney",
0-11025 Hz) -> ``ln(max(mel, 1e-5))``.  Es gilt ``n_frames = len(wav) // hop + 1``; Frame ``t`` ist auf
Sample ``t * hop`` zentriert.  Der Vokoder-Ausgang hat entsprechend die Länge ``(n_frames - 1) * hop``.
"""
from __future__ import annotations

from functools import lru_cache

import numpy as np
import torch
import torch.nn.functional as F

from stimme.audio.stt_features import stt_fbank  # noqa: F401  (Re-Export laut ARCHITEKTUR.md §5: audio.features.stt_fbank)
from stimme.config import TTS

_MAG_EPS = 1e-9  # unter der Wurzel (HiFi-GAN-Stil): stabiler Gradient bei Stille
_SLANEY_F_SP = 200.0 / 3.0
_SLANEY_MIN_LOG_HZ = 1000.0
_SLANEY_LOGSTEP = np.log(6.4) / 27.0


# --------------------------------------------------------------------------------------------------
# Slaney-Mel-Filterbank
# --------------------------------------------------------------------------------------------------
def hz_to_mel(f: np.ndarray | float) -> np.ndarray:
    """Slaney-Skala: linear bis 1 kHz (200/3 Hz je Mel), darüber logarithmisch."""
    f = np.asarray(f, dtype=np.float64)
    min_log_mel = _SLANEY_MIN_LOG_HZ / _SLANEY_F_SP
    log_part = min_log_mel + np.log(np.maximum(f, 1e-12) / _SLANEY_MIN_LOG_HZ) / _SLANEY_LOGSTEP
    return np.where(f >= _SLANEY_MIN_LOG_HZ, log_part, f / _SLANEY_F_SP)


def mel_to_hz(m: np.ndarray | float) -> np.ndarray:
    m = np.asarray(m, dtype=np.float64)
    min_log_mel = _SLANEY_MIN_LOG_HZ / _SLANEY_F_SP
    log_part = _SLANEY_MIN_LOG_HZ * np.exp(_SLANEY_LOGSTEP * (m - min_log_mel))
    return np.where(m >= min_log_mel, log_part, m * _SLANEY_F_SP)


def mel_filterbank(
    sr: int = TTS.sr, n_fft: int = TTS.n_fft, n_mels: int = TTS.n_mels, fmin: float = TTS.fmin, fmax: float = TTS.fmax
) -> np.ndarray:
    """Dreiecks-Filterbank ``[n_mels, n_fft//2+1]`` (float64), Slaney-Skala, Flächennormierung ``2/(f_hi-f_lo)``."""
    freqs = np.linspace(0.0, sr / 2.0, n_fft // 2 + 1)
    pts = mel_to_hz(np.linspace(hz_to_mel(fmin), hz_to_mel(fmax), n_mels + 2))
    lo, ctr, hi = pts[:-2, None], pts[1:-1, None], pts[2:, None]
    up = (freqs[None, :] - lo) / (ctr - lo)
    down = (hi - freqs[None, :]) / (hi - ctr)
    fb = np.maximum(0.0, np.minimum(up, down))
    fb *= (2.0 / (pts[2:] - pts[:-2]))[:, None]
    return fb


@lru_cache(maxsize=1)
def _fb_np() -> np.ndarray:
    return mel_filterbank().astype(np.float32)


_const_cache: dict[tuple, tuple[torch.Tensor, torch.Tensor]] = {}


def _consts(device: torch.device) -> tuple[torch.Tensor, torch.Tensor]:
    """(Hann-Fenster [win], Filterbank^T [n_bins, n_mels]) auf ``device`` (gecacht)."""
    key = (device.type, device.index)
    if key not in _const_cache:
        window = torch.hann_window(TTS.win, periodic=True, dtype=torch.float32, device=device)
        fb_t = torch.from_numpy(_fb_np()).to(device).T.contiguous()
        _const_cache[key] = (window, fb_t)
    return _const_cache[key]


# --------------------------------------------------------------------------------------------------
# STFT / Log-Mel
# --------------------------------------------------------------------------------------------------
def _as_float_tensor(wav: np.ndarray | torch.Tensor) -> torch.Tensor:
    if isinstance(wav, np.ndarray):
        if wav.dtype == np.int16:  # PCM16 -> [-1, 1)
            wav = wav.astype(np.float32) / 32768.0
        return torch.from_numpy(np.ascontiguousarray(wav, dtype=np.float32))
    if wav.dtype == torch.int16:
        return wav.to(torch.float32) / 32768.0
    return wav.to(torch.float32)


def _reflect_pad(x: torch.Tensor, pad: int) -> torch.Tensor:
    """Reflect-Padding ``[B, N] -> [B, N + 2*pad]``; funktioniert auch für ``N <= pad`` (mehrfache Spiegelung)."""
    n = x.shape[-1]
    if n == 0:
        return x.new_zeros(x.shape[0], 2 * pad)
    if n > pad:
        return F.pad(x.unsqueeze(1), (pad, pad), mode="reflect").squeeze(1)
    if n == 1:
        return x.expand(-1, 1 + 2 * pad).contiguous()
    idx = np.arange(-pad, n + pad)
    period = 2 * (n - 1)
    idx = np.abs(((idx + (n - 1)) % period) - (n - 1))
    return x[:, torch.from_numpy(idx)]


def tts_stft_mag(wav: np.ndarray | torch.Tensor) -> torch.Tensor:
    """Lineares Betragsspektrum ``[n_frames, 513]`` (bzw. ``[B, n_frames, 513]`` für ``[B, N]``)."""
    x = _as_float_tensor(wav)
    squeeze = x.dim() == 1
    if squeeze:
        x = x.unsqueeze(0)
    window, _ = _consts(x.device)
    x = _reflect_pad(x, TTS.n_fft // 2)
    spec = torch.stft(x, TTS.n_fft, TTS.hop, TTS.win, window, center=False, return_complex=True)  # [B, F, T]
    mag = torch.sqrt(spec.real.pow(2) + spec.imag.pow(2) + _MAG_EPS).transpose(1, 2)  # [B, T, F]
    return mag[0] if squeeze else mag


def _mel_from_mag(mag: torch.Tensor) -> torch.Tensor:
    _, fb_t = _consts(mag.device)
    return torch.log(torch.clamp(mag @ fb_t, min=TTS.log_floor))


def tts_mel(wav: np.ndarray | torch.Tensor) -> torch.Tensor:
    """Log-Mel ``[n_frames, 80]`` (float32) für ``wav`` (float32 in [-1, 1], 22050 Hz); ``n_frames = len//256 + 1``.

    ``[B, N]`` (gleich lange Signale) ergibt ``[B, n_frames, 80]``; Tensoren mit Gradient bleiben differenzierbar.
    int16-Arrays werden mit 1/32768 skaliert.
    """
    return _mel_from_mag(tts_stft_mag(wav))


def tts_mel_batch(wavs: torch.Tensor | list[np.ndarray | torch.Tensor]) -> torch.Tensor:
    """Batch-Variante: ``[B, N]`` (oder Liste gleich langer Signale) -> ``[B, n_frames, 80]``."""
    if isinstance(wavs, (list, tuple)):
        wavs = torch.stack([_as_float_tensor(w) for w in wavs])
    return tts_mel(wavs)


def tts_mel_energy(wav: np.ndarray | torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
    """``(logmel [T, 80], energy [T])`` aus einer einzigen STFT; Energie = L2-Norm des linearen Betragsspektrums je Frame."""
    mag = tts_stft_mag(wav)
    return _mel_from_mag(mag), torch.linalg.vector_norm(mag, dim=-1)


# --------------------------------------------------------------------------------------------------
# Griffin-Lim (Fallback-Vokoder)
# --------------------------------------------------------------------------------------------------
def mel_to_linear(logmel: np.ndarray | torch.Tensor, n_iter: int = 40) -> torch.Tensor:
    """Log-Mel ``[T, 80]`` -> nichtnegatives lineares Betragsspektrum ``[T, 513]`` (NNLS mit multiplikativen Updates).

    Löst ``min ||x F^T - m||^2, x >= 0`` je Frame (Lee-Seung-Updates), Start: auf die Bänder normierte Transponierte.
    Frames am Log-Floor (``ln 1e-5``) gelten als Stille (Betrag 0).
    """
    lm = torch.as_tensor(logmel, dtype=torch.float32)
    mel = torch.exp(lm)
    mel = torch.where(mel <= TTS.log_floor * 1.0001, torch.zeros_like(mel), mel)  # [T, 80]
    fb = torch.from_numpy(_fb_np()).to(mel.device)  # [80, 513]
    col = fb.sum(dim=0).clamp_min(1e-8)  # [513]
    x = (mel @ fb) / col  # normierte Transponierte als Startwert
    x = x.clamp_min(1e-10)
    num = mel @ fb  # [T, 513] = F^T m (konstant)
    for _ in range(n_iter):
        den = (x @ fb.T) @ fb
        x = x * num / den.clamp_min(1e-12)
    return x


def griffin_lim(
    logmel: np.ndarray | torch.Tensor, n_iter: int = 60, momentum: float = 0.99, seed: int = 0
) -> np.ndarray:
    """Fallback-Vokoder: Log-Mel ``[T, 80]`` -> Wellenform ``float32[(T-1)*hop]`` bei 22050 Hz.

    Mel -> lineares Betragsspektrum (NNLS, nichtnegativ), danach Fast-Griffin-Lim (Perraudin et al.,
    ``t_n = c_n + momentum * (c_n - c_{n-1})``). Startphase: Zufallsphase mit festem ``seed`` (deterministisch).
    """
    with torch.no_grad():
        mag = mel_to_linear(logmel)  # [T, 513]
        n_frames = mag.shape[0]
        n_out = (n_frames - 1) * TTS.hop
        if n_out <= 0:
            return np.zeros(0, dtype=np.float32)
        window, _ = _consts(mag.device)
        mag_t = mag.T.contiguous()  # [513, T]

        def istft(spec: torch.Tensor) -> torch.Tensor:
            return torch.istft(spec, TTS.n_fft, TTS.hop, TTS.win, window, center=True, length=n_out)

        def stft(x: torch.Tensor) -> torch.Tensor:  # = center=True/Reflect, auch für Signale kürzer als n_fft//2
            xp = _reflect_pad(x.unsqueeze(0), TTS.n_fft // 2)
            return torch.stft(xp, TTS.n_fft, TTS.hop, TTS.win, window, center=False, return_complex=True)[0]

        gen = torch.Generator().manual_seed(seed)
        phase = torch.rand(mag_t.shape, generator=gen) * (2.0 * np.pi) - np.pi
        t = torch.polar(mag_t, phase)  # aktuelle Schätzung mit Zielbetrag
        c_prev = None
        for _ in range(n_iter):
            c = stft(istft(t))  # Projektion auf konsistente Spektrogramme
            t = c if c_prev is None else c + momentum * (c - c_prev)
            c_prev = c
            t = t * (mag_t / t.abs().clamp_min(1e-9))  # Betrag erzwingen (Phase behalten)
        wav = istft(t)
    return wav.numpy().astype(np.float32)
