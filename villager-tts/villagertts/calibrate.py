"""Fit a ``Voice`` to reference recordings (e.g. your own copy of the game's sounds).

The fit matches the long-term average spectrum (1/3-octave bands, loud frames only) of
the references and estimates the resting pitch. It needs nothing but numpy/scipy.
This is how the built-in ``villager`` voice was calibrated.

    from villagertts.calibrate import fit_voice
    result = fit_voice(["idle1.wav", "idle2.wav", "no1.wav"])
    result.voice.save("meine_stimme.json")
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Callable, Sequence

import numpy as np

from .analysis import pitch_track
from .audio_io import read_wav
from .gestures import paint_unit
from .phones import HUM_SHAPE
from .synth import render
from .tracks import Tracks
from .units import Unit
from .voice import VILLAGER, Voice

CENTERS = 70.0 * 2.0 ** (np.arange(0, int(np.log2(9000.0 / 70.0) * 3) + 1) / 3.0)   # Hz
FIT_SR = 22050

# name -> (kind, index/field, low, high)
FREE_PARAMS: dict[str, tuple[str, object, float, float]] = {
    "F1": ("shape", 0, 600.0, 1100.0), "F2": ("shape", 1, 1100.0, 2300.0),
    "F3": ("shape", 2, 1800.0, 3400.0), "F4": ("shape", 3, 2800.0, 4200.0),
    "bw1": ("field", "bw1", 80.0, 900.0), "bw2": ("field", "bw2", 120.0, 900.0),
    "bw3": ("field", "bw3", 120.0, 900.0), "bw4": ("field", "bw4", 220.0, 900.0),
    "bw5": ("field", "bw5", 300.0, 1200.0), "f5": ("field", "f5", 3500.0, 5200.0),
    "open_quotient": ("field", "open_quotient", 0.55, 1.0),
    "breathiness": ("field", "breathiness", 0.0, 8.0),
    "floor": ("field", "floor", 0.0, 0.6),
    "brightness": ("field", "brightness", 0.5, 5.0),
    "nasality": ("field", "nasality", 0.0, 1.0),
    "h1": ("field", "h1", 0.0, 6.0),
    "source_hp": ("field", "source_hp", 0.5, 8.0),
    "h1_cut": ("field", "h1_cut", 0.8, 4.0),
    "lf_notch": ("field", "lf_notch", 150.0, 350.0),
    "lf_notch_bw": ("field", "lf_notch_bw", 20.0, 300.0),
}


def ltas_bands(x: np.ndarray, sr: int, nfft: int = 2048, active_db: float = 25.0) -> np.ndarray:
    """Long-term average spectrum in 1/3-octave bands (dB re. mean of 500-2000 Hz).

    Only frames within ``active_db`` of the loudest frame count, so silence is ignored.
    """
    x = np.asarray(x, dtype=np.float64)
    hop = nfft // 4
    win = np.hanning(nfft)
    frames = [np.abs(np.fft.rfft(x[i:i + nfft] * win)) ** 2 for i in range(0, max(1, len(x) - nfft), hop)]
    P = np.array(frames)
    e = P.sum(axis=1)
    if e.max() <= 0.0:                                    # silence: flat, nothing to fit
        return np.zeros(len(CENTERS))
    P = P[e > e.max() * 10 ** (-active_db / 10)]
    mean = P.mean(axis=0)
    f = np.fft.rfftfreq(nfft, 1 / sr)
    out = np.empty(len(CENTERS))
    for k, fc in enumerate(CENTERS):
        sel = (f >= fc / 2 ** (1 / 6)) & (f < fc * 2 ** (1 / 6))
        out[k] = 10 * np.log10(mean[sel].mean() + 1e-20) if sel.any() else -200.0
    return out - out[(CENTERS > 500) & (CENTERS < 2000)].mean()


def reference_profile(paths: Sequence[str]) -> tuple[np.ndarray, float]:
    """Mean LTAS (dB per band) and resting pitch (Hz) over the reference files."""
    spectra, rest = [], []
    for p in paths:
        x, sr = read_wav(p)
        nfft = 4096 if sr >= 32000 else 2048
        spectra.append(ltas_bands(x, sr, nfft=nfft))
        t, f0 = pitch_track(x, sr, fmin=50.0, fmax=450.0)
        v = f0[f0 > 0]
        if len(v) >= 6:
            rest.append(float(np.percentile(v, 25)))        # the plateau, not the glide start
    if not spectra:
        raise ValueError("keine Referenzdateien")
    return np.mean(spectra, axis=0), (float(np.median(rest)) if rest else VILLAGER.base_f0)


def probe_signal(voice: Voice, sr: int = FIT_SR, seed: int = 1) -> np.ndarray:
    """Two falling-glide "uh" syllables, the test sound the spectrum fit is run on."""
    tr = Tracks(1.3)
    rng = np.random.default_rng(0)
    t = 0.1
    for _ in range(2):
        u = Unit(onset="h", v1="@", dur=0.45, contour=[(0, 11), (0.35, 0.5), (1, -0.5)])
        t = paint_unit(tr, u, t, voice, 1.0, rng) + 0.05
    return render(tr, voice, sr, seed=seed)


def apply_params(base: Voice, names: Sequence[str], x: np.ndarray) -> Voice:
    """Voice with the free parameters ``names`` set to ``x`` (hum=1 so shape is used as is)."""
    shape = list(base.shape or HUM_SHAPE)
    changes: dict[str, float] = {}
    for n, v in zip(names, x):
        kind, key, _, _ = FREE_PARAMS[n]
        if kind == "shape":
            shape[int(key)] = float(v)               # type: ignore[arg-type]
        else:
            changes[str(key)] = float(v)
    return base.with_(shape=tuple(shape), hum=1.0, **changes)


@dataclass
class FitResult:
    voice: Voice
    rms_db: float                 # remaining band error
    target: np.ndarray
    achieved: np.ndarray
    evaluations: int


def fit_voice(paths: Sequence[str], start: Voice = VILLAGER, free: Sequence[str] | None = None,
              rounds: int = 2, maxiter: int = 500,
              progress: Callable[[str], None] | None = None) -> FitResult:
    """Optimise ``free`` voice parameters so the probe sound's spectrum matches the references."""
    from scipy.optimize import minimize

    free = list(free if free is not None else FREE_PARAMS)
    target, rest_f0 = reference_profile(paths)
    base = start.with_(base_f0=rest_f0, jitter=max(start.jitter, 0.015), shimmer=max(start.shimmer, 0.08))
    lo = np.array([FREE_PARAMS[n][2] for n in free])
    hi = np.array([FREE_PARAMS[n][3] for n in free])
    mask = (CENTERS < 9000) & (CENTERS > 75)
    shape0 = list(base.shape or HUM_SHAPE)
    x0 = []
    for n in free:
        kind, key, _, _ = FREE_PARAMS[n]
        x0.append(shape0[int(key)] if kind == "shape" else getattr(base, str(key)))   # type: ignore[arg-type]
    x0 = np.clip(np.array(x0, dtype=float), lo, hi)
    evals = 0

    def cost(x: np.ndarray) -> float:
        nonlocal evals
        if np.any(x < lo) or np.any(x > hi):
            return 1e3
        evals += 1
        y = probe_signal(apply_params(base, free, x))
        L = ltas_bands(y, FIT_SR)
        return float(np.sqrt(np.mean((L[mask] - target[mask]) ** 2)))

    best = x0
    best_cost = cost(x0)
    for r in range(rounds):
        res = minimize(cost, best, method="Nelder-Mead",
                       options={"maxiter": maxiter, "xatol": 1.0, "fatol": 0.02, "adaptive": True})
        if res.fun <= best_cost:
            best, best_cost = res.x, float(res.fun)
        if progress:
            progress(f"Runde {r + 1}/{rounds}: Fehler {best_cost:.2f} dB ({evals} Auswertungen)")

    fitted = apply_params(base, free, best).with_(name=base.name, hum=start.hum)
    achieved = ltas_bands(probe_signal(fitted), FIT_SR)
    return FitResult(fitted, best_cost, target, achieved, evals)
