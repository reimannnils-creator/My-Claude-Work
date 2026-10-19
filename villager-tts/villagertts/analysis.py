"""Small signal-analysis helpers used by the tests and the tuning tools."""

from __future__ import annotations

import numpy as np


def pitch_track(x: np.ndarray, sr: int, fmin: float = 60.0, fmax: float = 450.0,
                hop_s: float = 0.010, win_s: float = 0.040, thresh: float = 0.30):
    """Autocorrelation pitch tracker with continuity. Returns (times, f0), 0 for unvoiced.

    Each frame offers a few autocorrelation peaks; the one closest to the previous
    frame's pitch wins (within +/-30 %), which suppresses octave jumps.
    """
    x = np.asarray(x, dtype=np.float64)
    hop = int(hop_s * sr)
    win = int(win_s * sr)
    lag_min = int(sr / fmax)
    lag_max = min(int(sr / fmin), win - 1)
    gate = 0.04 * (np.max(np.abs(x)) + 1e-12)
    times, f0 = [], []
    prev = 0.0
    miss = 0
    for start in range(0, max(1, len(x) - win), hop):
        seg = x[start:start + win]
        times.append((start + win / 2) / sr)
        if np.max(np.abs(seg)) < gate:
            f0.append(0.0)
            prev = 0.0
            continue
        seg = seg - seg.mean()
        spec = np.fft.rfft(seg, 2 * win)
        ac = np.fft.irfft(spec * np.conj(spec))[:lag_max + 2]
        if ac[0] <= 0:
            f0.append(0.0)
            prev = 0.0
            continue
        ac = ac / ac[0]
        cands = []
        for lag in range(max(lag_min, 1), lag_max + 1):
            if ac[lag] >= thresh and ac[lag] >= ac[lag - 1] and ac[lag] > ac[lag + 1]:
                a, b, c = ac[lag - 1], ac[lag], ac[lag + 1]
                den = a - 2 * b + c
                ref = lag + (0.5 * (a - c) / den if den != 0 else 0.0)
                cands.append((float(ac[lag]), sr / ref))
        if not cands:
            f0.append(0.0)
            miss += 1
            if miss > 4:
                prev = 0.0
                miss = 0
            continue
        cands.sort(reverse=True)
        best = cands[0]
        for c in cands[1:]:                          # a strong peak an octave up beats a subharmonic
            if abs(np.log2(c[1] / (2 * best[1]))) < 0.1 and c[0] >= 0.8 * best[0]:
                best = c
                break
        if prev > 0:
            near = [c for c in cands if abs(np.log2(c[1] / prev)) < 0.38 and c[0] > 0.5 * best[0]]
            if near:
                best = max(near, key=lambda c: c[0])
            else:                                    # an implausible jump (octave error): skip frame
                miss += 1
                f0.append(0.0)
                if miss > 4:                         # ...unless it persists: accept the new pitch
                    prev = 0.0
                    miss = 0
                continue
        f0.append(best[1])
        prev = best[1]
        miss = 0
    return np.array(times), np.array(f0)


def rms_db(x: np.ndarray) -> float:
    return 20 * np.log10(np.sqrt(np.mean(np.square(x))) + 1e-12)


def band_energy_db(x: np.ndarray, sr: int, lo: float, hi: float) -> float:
    spec = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2
    f = np.fft.rfftfreq(len(x), 1 / sr)
    m = (f >= lo) & (f < hi)
    return 10 * np.log10(spec[m].sum() + 1e-18)


def spectral_centroid(x: np.ndarray, sr: int) -> float:
    spec = np.abs(np.fft.rfft(x * np.hanning(len(x))))
    f = np.fft.rfftfreq(len(x), 1 / sr)
    return float((spec * f).sum() / (spec.sum() + 1e-12))


def active_regions(x: np.ndarray, sr: int, thresh_db: float = -40.0, min_gap_s: float = 0.03):
    """Return [(start_s, end_s)] of stretches louder than ``thresh_db`` below the peak."""
    env = np.abs(x)
    k = max(1, int(0.005 * sr))
    env = np.convolve(env, np.ones(k) / k, mode="same")
    on = env > np.max(env) * 10 ** (thresh_db / 20)
    regions = []
    i = 0
    n = len(on)
    while i < n:
        if on[i]:
            j = i
            gap = 0
            end = i
            while j < n and gap < min_gap_s * sr:
                if on[j]:
                    gap = 0
                    end = j
                else:
                    gap += 1
                j += 1
            regions.append((i / sr, end / sr))
            i = j
        else:
            i += 1
    return regions


def active_duration(x: np.ndarray, sr: int, thresh_db: float = -30.0) -> float:
    """Seconds between the first and last 5 ms-RMS value within ``thresh_db`` of the peak."""
    x = np.asarray(x, dtype=np.float64)
    k = max(1, int(0.01 * sr))
    env = np.sqrt(np.convolve(x * x, np.ones(k) / k, mode="same"))
    on = np.flatnonzero(env > env.max() * 10 ** (thresh_db / 20)) if env.max() > 0 else []
    return float((on[-1] - on[0]) / sr) if len(on) else 0.0
