"""Turn ordinary (neural) speech into the villager's voice, cleanly.

WORLD analysis/resynthesis (pitch, spectral envelope, aperiodicity) keeps the words and the natural
sound of the speech; only what makes a villager is changed:

* pitch: a low register (~100 Hz) and, on every syllable, the sinking glide measured on the original
  sounds (starts ~9 semitones higher and falls to rest within ~0.2 s)
* vocal tract: formants are moved down (bigger head) and the spectrum is pulled towards the villager's
  long-term spectrum (open "uh" vowel, strong mid range)
* no added noise: the result stays clean
"""

from __future__ import annotations

import numpy as np
import pyworld as pw
from scipy.signal import resample_poly

from .calibrate import probe_signal
from .voice import Voice

WORK_SR = 22050
FRAME_MS = 5.0
NFFT_SP = 1024


def _syllable_peaks(x: np.ndarray, sr: int, frame_s: float, n_frames: int) -> np.ndarray:
    """Frame indices of syllable peaks (maxima of the smoothed loudness envelope)."""
    k = int(0.02 * sr)
    env = np.sqrt(np.convolve(x * x, np.ones(k) / k, mode="same"))
    step = int(frame_s * sr)
    e = np.array([env[i * step:(i + 1) * step].mean() if i * step < len(env) else 0.0
                  for i in range(n_frames)])
    sm = np.convolve(e, np.hanning(9) / np.hanning(9).sum(), mode="same")
    thr = 0.25 * sm.max()
    return np.array([i for i in range(2, len(sm) - 2)
                     if sm[i] > thr and sm[i] == sm[max(0, i - 3):i + 4].max()], dtype=int)


def _villager_envelope(voice: Voice, n_bins: int) -> np.ndarray:
    """The voice's long-term log spectrum on the WORLD frequency grid (n_bins,)."""
    y = probe_signal(voice, WORK_SR)
    spec = np.abs(np.fft.rfft(y.reshape(-1)[:len(y) // 1024 * 1024].reshape(-1, 1024) * np.hanning(1024), axis=1))
    e = np.log(spec + 1e-9)
    loud = e.mean(axis=1) > e.mean(axis=1).max() - 2.3
    ltas = e[loud].mean(axis=0)
    # smooth over ~300 Hz so only the broad shape remains
    k = 7
    ltas = np.convolve(np.pad(ltas, k, mode="edge"), np.ones(2 * k + 1) / (2 * k + 1), mode="valid")
    return np.interp(np.linspace(0, 1, n_bins), np.linspace(0, 1, len(ltas)), ltas)


def convert(speech: np.ndarray, sr_in: int, voice: Voice, seed: int = 0, shift_st: float = 0.0,
            out_sr: int = 44100, villager: float = 0.82, variety: float = 1.0,
            squeak: float = 1.0) -> np.ndarray:
    """Villager version of ``speech`` (float64 at ``out_sr``, not normalised).

    ``villager`` 0..1: 0 = the speech unchanged, 1 = as villager as it gets.
    ``squeak`` scales how high/small the voice is (pitch register, formants, brightness).
    """
    v = float(np.clip(villager, 0.0, 1.2))
    x = np.asarray(speech, dtype=np.float64)
    if sr_in != WORK_SR:
        g = np.gcd(sr_in, WORK_SR)
        x = resample_poly(x, WORK_SR // g, sr_in // g)
    sr = WORK_SR
    x = np.ascontiguousarray(x)

    f0, t = pw.harvest(x, sr, f0_floor=65.0, f0_ceil=380.0, frame_period=FRAME_MS)
    f0 = pw.stonemask(x, f0, t, sr)
    sp = pw.cheaptrick(x, f0, t, sr, fft_size=NFFT_SP)
    ap = pw.d4c(x, f0, t, sr, fft_size=NFFT_SP)
    voiced = f0 > 0

    # ---- pitch
    if voiced.any():
        med = float(np.median(f0[voiced]))
        st = np.zeros(len(f0))
        st[voiced] = 12 * np.log2(f0[voiced] / med)
        good = np.flatnonzero(voiced)
        st = np.interp(np.arange(len(f0)), good, st[good])
        frame_s = FRAME_MS / 1000.0
        glide = np.zeros(len(f0))
        for pk in _syllable_peaks(x, sr, frame_s, len(f0)):
            start = max(0, pk - 3)
            for i in range(start, min(len(f0), start + int(0.5 / frame_s))):
                glide[i] = max(glide[i], 7.0 * variety * v * np.exp(-(i - start) * frame_s / 0.13))
        target = voice.base_f0 * 1.0 * 2.0 ** (5.0 * squeak / 12.0)       # ~150 Hz: a small, squeaky villager
        reg = np.exp((1 - min(1.0, 1.2 * v)) * np.log(med) + min(1.0, 1.2 * v) * np.log(target))
        melody = (1.0 - 0.45 * v) * voice.melody
        f0_new = reg * 2.0 ** ((melody * st + glide + shift_st) / 12.0)
        sm = np.convolve(np.pad(f0_new, 3, mode="edge"), np.ones(7) / 7, mode="valid")   # smooth: no 'bubbling'
        f0 = np.where(voiced, sm, 0.0)

    # ---- vocal tract: formants down, spectrum towards the villager's
    n_bins = sp.shape[1]
    alpha = 1.0 + 0.07 * v * squeak                          # > 1 raises all formants: small head, no 'underwater'
    src = np.arange(n_bins) / alpha
    warped = np.empty_like(sp)
    for i in range(len(sp)):
        warped[i] = np.interp(src, np.arange(n_bins), sp[i], right=sp[i, -1])
    # brightness and nasal mid range instead of the villager's dark long-term spectrum
    freq = np.arange(n_bins) / n_bins * (sr / 2)
    lift = 0.9 * v * squeak * np.clip((freq - 1500.0) / 2500.0, 0.0, 1.0)                  # up to ~8 dB above 4 kHz
    nasal = 0.45 * v * np.exp(-0.5 * ((freq - 1300.0) / 450.0) ** 2)                      # ~4 dB around 1.3 kHz
    sp2 = warped * np.exp(lift + nasal)[None, :]

    y = pw.synthesize(np.ascontiguousarray(f0), np.ascontiguousarray(sp2), np.ascontiguousarray(ap), sr, FRAME_MS)
    if out_sr != sr:
        g = np.gcd(out_sr, sr)
        y = resample_poly(y, out_sr // g, sr // g)
    return y
