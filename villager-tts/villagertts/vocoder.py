"""Cross-synthesis: turn ordinary (neural) speech into the villager's voice.

The words, rhythm and consonants come from a real speech signal; the *voice* is the villager's:

    speech ──► f0 contour ──► remapped to the villager's register (+ falling glides)
          └──► spectral envelope (what is being said) ─┐
    villager excitation (glottal pulses, f0 tone, breath, noise) ─►(whitened)─► × target envelope

The target envelope is the villager's own long-term spectrum (taken from the voice model that was
fitted to the original sounds) plus the *dynamic* part of the speech envelope, so vowels and
consonants stay recognisable while pitch, timbre, roughness and noise floor are the villager's.
"""

from __future__ import annotations

import numpy as np
from scipy.signal import resample_poly, sosfilt

from .analysis import pitch_track
from .calibrate import probe_signal
from .synth import _anti, _dcblock, _highpass2, _res, glottal_derivative
from .voice import Voice

WORK_SR = 22050
NFFT = 1024
HOP = 256
LIFTER = 36                      # cepstral smoothing: keeps formants, drops the pitch harmonics
LOG_FLOOR = -7.0                 # natural-log amplitude, ~ -60 dB below the long-term level


def _cepstral_envelope(log_mag: np.ndarray, lifter: int = LIFTER) -> np.ndarray:
    """Smooth log-magnitude spectra (frames, bins) by low-quefrency liftering."""
    cep = np.fft.irfft(log_mag, axis=1)
    cep[:, lifter:-lifter] = 0.0
    return np.fft.rfft(cep, axis=1).real


def _stft(x: np.ndarray):
    win = np.sqrt(np.hanning(NFFT + 1)[:-1])
    xp = np.pad(x, (NFFT, NFFT + HOP))
    n = 1 + (len(xp) - NFFT) // HOP
    idx = np.arange(NFFT)[None, :] + HOP * np.arange(n)[:, None]
    return np.fft.rfft(xp[idx] * win, axis=1), win


def _istft(spec: np.ndarray, win: np.ndarray, length: int) -> np.ndarray:
    frames = np.fft.irfft(spec, n=NFFT, axis=1) * win
    n = len(frames)
    out = np.zeros(HOP * (n - 1) + NFFT)
    norm = np.zeros_like(out)
    for i in range(n):
        out[i * HOP:i * HOP + NFFT] += frames[i]
        norm[i * HOP:i * HOP + NFFT] += win * win
    out = out / np.maximum(norm, 1e-8)
    return out[NFFT:NFFT + length]


def _target_envelope(voice: Voice) -> np.ndarray:
    """The voice's own long-term log spectrum (bins,), from a rendered probe vowel."""
    y = probe_signal(voice, WORK_SR)
    spec, _ = _stft(y)
    mag = np.log(np.abs(spec) + 1e-9)
    energy = mag.mean(axis=1)
    loud = energy > energy.max() - 2.3                          # ~20 dB
    return _cepstral_envelope(mag[loud]).mean(axis=0)


def syllable_onsets(x: np.ndarray, sr: int, hop_s: float, n_frames: int) -> np.ndarray:
    """Frame indices of syllable peaks (loudness maxima of the smoothed envelope)."""
    k = int(0.02 * sr)
    env = np.sqrt(np.convolve(x * x, np.ones(k) / k, mode="same"))
    step = int(hop_s * sr)
    e = np.array([env[i * step:(i + 1) * step].mean() if i * step < len(env) else 0.0 for i in range(n_frames)])
    sm = np.convolve(e, np.hanning(9) / np.hanning(9).sum(), mode="same")
    thr = 0.25 * sm.max()
    peaks = [i for i in range(2, len(sm) - 2) if sm[i] > thr and sm[i] == sm[max(0, i - 3):i + 4].max()]
    return np.array(peaks, dtype=int)


def remap_pitch(f0: np.ndarray, voiced: np.ndarray, hop_s: float, voice: Voice, shift_st: float = 0.0,
                variety: float = 1.0, peaks: np.ndarray | None = None, glide_st: float = 9.0) -> np.ndarray:
    """Speech f0 -> villager f0 (Hz per frame).

    The villager does not intone, it *sinks*: every sound starts ~9 semitones above its resting pitch and
    falls to it within ~0.2 s (measured on the original sounds). So each syllable peak of the speech
    gets such a glide; the speech's own melody is only kept in a small amount.
    """
    out = np.full(len(f0), voice.base_f0)
    if not voiced.any():
        return out
    st = np.zeros(len(f0))
    st[voiced] = 12 * np.log2(f0[voiced] / np.median(f0[voiced]))
    st = np.where(voiced, st, np.nan)
    good = np.flatnonzero(voiced)
    st = np.interp(np.arange(len(f0)), good, st[good])           # hold through unvoiced gaps
    glide = np.zeros(len(f0))
    for pk in (peaks if peaks is not None else []):
        start = max(0, pk - 4)                                   # glide begins just before the peak
        for i in range(start, min(len(f0), start + int(0.5 / hop_s))):
            glide[i] = max(glide[i], glide_st * variety * np.exp(-(i - start) * hop_s / 0.15))
    return voice.base_f0 * 2.0 ** ((0.6 * voice.melody * st + glide + shift_st) / 12.0)


def convert(speech: np.ndarray, sr_in: int, voice: Voice, seed: int = 0, shift_st: float = 0.0,
            out_sr: int = 44100, strength: float = 0.7, variety: float = 1.0) -> np.ndarray:
    """Return the villager version of ``speech`` (float64, at ``out_sr``, not normalised).

    ``strength`` (0..1.2) is how much of the speech's own spectral detail is kept: 1 = full
    intelligibility, 0 = a villager hum that only follows the loudness.
    """
    rng = np.random.default_rng(seed)
    x = np.asarray(speech, dtype=np.float64)
    if sr_in != WORK_SR:
        g = np.gcd(sr_in, WORK_SR)
        x = resample_poly(x, WORK_SR // g, sr_in // g)
    if len(x) < NFFT:
        x = np.pad(x, (0, NFFT - len(x)))
    n = len(x)
    sr = WORK_SR

    # ---- pitch of the speech, remapped to the villager's register
    hop_s = 0.005
    tt, f0 = pitch_track(x, sr, fmin=65.0, fmax=380.0, hop_s=hop_s, win_s=0.040)
    voiced = f0 > 0
    # close one-frame holes so a vowel is one voiced stretch
    for i in range(1, len(voiced) - 1):
        if not voiced[i] and voiced[i - 1] and voiced[i + 1]:
            voiced[i] = True
            f0[i] = 0.5 * (f0[i - 1] + f0[i + 1])
    peaks = syllable_onsets(x, sr, hop_s, len(f0))
    vf0 = remap_pitch(f0, voiced, hop_s, voice, shift_st, variety, peaks)
    pos = (np.arange(n) / sr - tt[0]) / hop_s
    f0_s = np.exp(np.interp(pos, np.arange(len(vf0)), np.log(vf0)))
    vm = np.interp(pos, np.arange(len(voiced)), voiced.astype(float))
    vm = sosfilt(_lowpass_sos(120.0, sr), vm)
    vm = np.clip(vm, 0.0, 1.0)

    # ---- villager excitation
    oq = np.full(n, voice.open_quotient)
    creak = np.full(n, voice.creak)
    pulse, _, phase = glottal_derivative(f0_s, oq, creak, voice.jitter, rng, sr)
    if voice.source_hp > 0:
        pulse = sosfilt(_highpass2(voice.source_hp * voice.base_f0, sr, order=6), pulse)
    breath = rng.standard_normal(n)
    voiced_exc = pulse + 0.18 * voice.breathiness * 0.25 * breath
    # villager roughness: irregular amplitude (shimmer) on top of the jittery pulses
    shim = 1.0 + voice.shimmer * 2.0 * np.convolve(rng.standard_normal(n), np.hanning(int(sr / 40)) / np.hanning(int(sr / 40)).sum(), mode="same") * 3.0
    exc = vm * voiced_exc * shim + (1.0 - vm) * 0.35 * breath

    # ---- spectral shaping in the STFT domain
    spec_s, _ = _stft(x)
    spec_e, win = _stft(exc)
    mag_s = np.log(np.abs(spec_s) + 1e-9)
    mag_e = np.log(np.abs(spec_e) + 1e-9)
    env_s = _cepstral_envelope(mag_s)
    env_e = _cepstral_envelope(mag_e)
    level = env_s.mean(axis=1)
    loud = level > level.max() - 3.5
    ltas = env_s[loud].mean(axis=0)
    dyn = np.maximum(env_s - ltas[None, :], LOG_FLOOR)
    target = _target_envelope(voice)[None, :] + strength * dyn
    gain = np.exp(target - env_e)
    out = _istft(spec_e * gain, win, n)

    # ---- villager finish: noise floor, fixed low-frequency notch, rumble removal
    act = np.clip(np.interp(np.arange(n), np.linspace(0, n, len(level)), np.exp(level - level.max())), 0, 1)
    peak_ref = np.percentile(np.abs(out), 99.5) + 1e-9
    if voice.floor > 0:
        fl = sosfilt(_highpass2(voice.source_hp * voice.base_f0 if voice.source_hp > 0 else 350.0, sr,
                                order=6), rng.standard_normal(n))
        out = out + voice.floor * 0.12 * peak_ref * np.sqrt(act) * fl
    if voice.lf_notch > 0:
        t = voice.tract
        notch = np.stack([_anti(np.array([voice.lf_notch * t]), np.array([voice.lf_notch_bw]), sr)[0],
                          _res(np.array([voice.lf_notch * t]), np.array([3 * voice.lf_notch_bw + 60.0]), sr)[0]])
        out = sosfilt(notch, out)
    out = sosfilt(_dcblock(sr), out)

    if out_sr != sr:
        g = np.gcd(out_sr, sr)
        out = resample_poly(out, out_sr // g, sr // g)
    return out


def _lowpass_sos(fc: float, sr: int) -> np.ndarray:
    p = np.exp(-2.0 * np.pi * fc / sr)
    return np.array([[1.0 - p, 0.0, 0.0, 1.0, -p, 0.0]])
