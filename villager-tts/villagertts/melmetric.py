"""Log-mel spectrogram distance between two sounds (onset-aligned): a perceptual-ish fit measure."""

from __future__ import annotations

import numpy as np

N_MELS = 64
FLOOR_DB = -70.0


def _mel(f):
    return 2595.0 * np.log10(1.0 + np.asarray(f) / 700.0)


def _imel(m):
    return 700.0 * (10.0 ** (np.asarray(m) / 2595.0) - 1.0)


def mel_filterbank(sr: int, nfft: int, n_mels: int = N_MELS, fmin: float = 60.0, fmax: float = 12000.0):
    fmax = min(fmax, sr / 2 - 1)
    pts = _imel(np.linspace(_mel(fmin), _mel(fmax), n_mels + 2))
    bins = np.fft.rfftfreq(nfft, 1.0 / sr)
    fb = np.zeros((n_mels, len(bins)))
    for i in range(n_mels):
        lo, c, hi = pts[i], pts[i + 1], pts[i + 2]
        up = (bins - lo) / (c - lo)
        down = (hi - bins) / (hi - c)
        fb[i] = np.maximum(0.0, np.minimum(up, down))
    return fb


def log_mel(x: np.ndarray, sr: int, hop_s: float = 0.01, nfft: int = 1024) -> np.ndarray:
    """(frames, mels) in dB, peak-normalised to 0 dB and floored."""
    x = np.asarray(x, dtype=np.float64)
    hop = int(hop_s * sr)
    win = np.hanning(nfft)
    xp = np.pad(x, (0, nfft))
    n = max(1, 1 + (len(x) - 1) // hop)
    frames = np.stack([xp[i * hop:i * hop + nfft] * win for i in range(n)])
    P = np.abs(np.fft.rfft(frames, axis=1)) ** 2
    M = P @ mel_filterbank(sr, nfft).T
    L = 10.0 * np.log10(M + 1e-12)
    L -= L.max()
    return np.maximum(L, FLOOR_DB)


def _onset(L: np.ndarray, thresh_db: float = -35.0) -> int:
    energy = 10 * np.log10(np.mean(10 ** (L / 10), axis=1) + 1e-12)
    energy -= energy.max()
    idx = np.flatnonzero(energy > thresh_db)
    return int(idx[0]) if len(idx) else 0


def mel_distance(a: np.ndarray, b: np.ndarray, sr_a: int, sr_b: int | None = None,
                 pad_frames: int = 3) -> float:
    """Mean absolute dB difference of onset-aligned log-mel spectrograms (lower = more alike)."""
    La = log_mel(a, sr_a)
    Lb = log_mel(b, sr_b or sr_a)
    oa, ob = _onset(La), _onset(Lb)
    a_ = La[max(0, oa - pad_frames):]
    b_ = Lb[max(0, ob - pad_frames):]
    n = max(len(a_), len(b_))
    pa = np.full((n, N_MELS), FLOOR_DB)
    pb = np.full((n, N_MELS), FLOOR_DB)
    pa[:len(a_)] = a_
    pb[:len(b_)] = b_
    return float(np.mean(np.abs(pa - pb)))
