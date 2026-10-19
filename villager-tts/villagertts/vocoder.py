"""Turn ordinary (neural) speech into the villager's voice, cleanly.

WORLD analysis/resynthesis (pitch, spectral envelope, aperiodicity) keeps the words and the natural
sound of the speech. What makes the villager voice was measured on ~2200 real villager voice lines
(Villager-News add-on, see tools/fit_ref_envelope.py):

* high, lively pitch: median ~260 Hz and about twice the pitch range of normal speech
* the long-term spectrum of that voice (data/ref_envelope.json), applied as a gentle, bounded EQ
* clean: no added noise, no deep register, no strong formant warp
"""

from __future__ import annotations

import json
import os

import numpy as np
import pyworld as pw
from scipy.signal import resample_poly

from .voice import Voice

WORK_SR = 22050
FRAME_MS = 5.0
NFFT_SP = 1024
REF_F0 = 275.0            # register of the villager voice (median of the reference lines ~260 Hz after pitch tracking)
REF_MELODY = 2.0          # their pitch range relative to plain speech
# extra aperiodicity (breathiness) of the reference voice above 2 kHz, measured against plain Piper speech
AP_BANDS = ((0.0, 0.01), (1000.0, 0.01), (2000.0, 0.08), (4000.0, 0.11), (6000.0, 0.10), (8000.0, 0.05))
AP_STRENGTH = 0.6
EQ_LIMIT = 1.0            # max EQ gain (log amplitude, ~8.7 dB)

_REF = None


def _ref_curve() -> np.ndarray:
    global _REF
    if _REF is None:
        path = os.path.join(os.path.dirname(__file__), "data", "ref_envelope.json")
        with open(path) as fh:
            _REF = np.asarray(json.load(fh)["log_amp"], dtype=np.float64)
    return _REF


def _eq_gain(sp: np.ndarray, voiced: np.ndarray, strength: float) -> np.ndarray:
    """Log-amplitude gain per FFT bin that moves the long-term envelope of ``sp`` towards the reference."""
    n_bins = sp.shape[1]
    ref = _ref_curve()
    ok = voiced.copy()
    lev = np.log(sp.mean(axis=1) + 1e-12)
    if ok.sum() < 5:
        return np.zeros(n_bins)
    ok &= lev > np.percentile(lev[voiced], 30)
    cur = np.log(sp[ok] + 1e-12).mean(axis=0) / 2.0
    k = 6
    cur = np.convolve(np.pad(cur, k, mode="edge"), np.ones(2 * k + 1) / (2 * k + 1), mode="valid")
    ref_full = np.interp(np.linspace(0, 1, n_bins), np.linspace(0, 1, len(ref)), ref)
    diff = ref_full - cur
    diff -= diff[(np.arange(n_bins) / n_bins * WORK_SR / 2 > 300) & (np.arange(n_bins) / n_bins * WORK_SR / 2 < 3000)].mean()
    return np.clip(diff, -EQ_LIMIT, EQ_LIMIT) * strength


def convert(speech: np.ndarray, sr_in: int, voice: Voice, seed: int = 0, shift_st: float = 0.0,
            out_sr: int = 44100, villager: float = 0.82, variety: float = 1.0,
            squeak: float = 1.0, hm: float = 0.6) -> np.ndarray:
    """Villager version of ``speech`` (float64 at ``out_sr``, not normalised).

    ``villager`` 0..1: 0 = the speech unchanged, 1 = as villager as it gets.
    ``squeak`` scales the register: 1 = the reference villager (~260 Hz), lower = deeper.
    ``variety`` scales the pitch range.
    ``hm`` adds the villager's nasal 'hmm' colour (closed-mouth murmur resonances) and a slight, steady roughness.
    """
    v = float(np.clip(villager, 0.0, 1.2))
    x = np.asarray(speech, dtype=np.float64)
    if sr_in != WORK_SR:
        g = np.gcd(sr_in, WORK_SR)
        x = resample_poly(x, WORK_SR // g, sr_in // g)
    sr = WORK_SR
    x = np.ascontiguousarray(x)

    f0, t = pw.harvest(x, sr, f0_floor=65.0, f0_ceil=500.0, frame_period=FRAME_MS)
    f0 = pw.stonemask(x, f0, t, sr)
    sp = pw.cheaptrick(x, f0, t, sr, fft_size=NFFT_SP)
    ap = pw.d4c(x, f0, t, sr, fft_size=NFFT_SP)
    voiced = f0 > 0

    # ---- pitch: higher register, wider melody
    if voiced.any():
        med = float(np.median(f0[voiced]))
        st = np.zeros(len(f0))
        st[voiced] = 12 * np.log2(f0[voiced] / med)
        good = np.flatnonzero(voiced)
        st = np.interp(np.arange(len(f0)), good, st[good])
        target = REF_F0 * 2.0 ** ((squeak - 1.0) * 0.5)
        w = min(1.0, v)
        reg = np.exp((1 - w) * np.log(med) + w * np.log(target))
        gain = 1.0 + (REF_MELODY - 1.0) * w * variety
        f0_new = reg * 2.0 ** ((gain * st + shift_st) / 12.0)
        sm = np.convolve(np.pad(f0_new, 2, mode="edge"), np.ones(5) / 5, mode="valid")
        if hm > 0:                      # slight, slow-ish pitch roughness (jitter ~1.5 % at hm=1)
            rng = np.random.default_rng(seed + 7)
            jit = np.convolve(rng.standard_normal(len(sm) + 4), np.ones(3) / 3, mode="same")[2:-2]
            sm = sm * (1.0 + 0.02 * hm * min(1.0, v) * jit)
        f0 = np.where(voiced, np.clip(sm, 60.0, 900.0), 0.0)

    # ---- spectrum: towards the reference voice's long-term envelope
    sp2 = sp * np.exp(2.0 * _eq_gain(sp, voiced, min(1.0, v)))[None, :]
    if hm > 0:                          # 'hmm': nasal murmur at ~270 Hz and ~1.1 kHz, anti-resonance near 600 Hz
        fq = np.arange(sp.shape[1]) / (sp.shape[1] - 1) * (sr / 2)
        g = (0.55 * np.exp(-0.5 * ((fq - 270.0) / 90.0) ** 2) + 0.4 * np.exp(-0.5 * ((fq - 1100.0) / 280.0) ** 2)
             - 0.35 * np.exp(-0.5 * ((fq - 650.0) / 120.0) ** 2))
        sp2 = sp2 * np.exp(2.0 * hm * min(1.0, v) * g)[None, :]

    freq = np.arange(n_bins := ap.shape[1]) / (n_bins - 1) * (sr / 2)
    delta = np.interp(freq, [b[0] for b in AP_BANDS], [b[1] for b in AP_BANDS])
    ap2 = np.clip(ap + delta[None, :] * AP_STRENGTH * min(1.0, v), 0.0, 0.999)
    if hm > 0:                          # a husky edge in the low harmonics
        ap2 = np.clip(ap2 + (0.10 * hm * min(1.0, v)) * np.exp(-freq / 1500.0)[None, :], 0.0, 0.999)

    y = pw.synthesize(np.ascontiguousarray(f0), np.ascontiguousarray(sp2), np.ascontiguousarray(ap2), sr, FRAME_MS)
    if out_sr != sr:
        g = np.gcd(out_sr, sr)
        y = resample_poly(y, out_sr // g, sr // g)
    return y
