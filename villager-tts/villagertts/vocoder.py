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
_VN = None
_VN_MISSING = False
VN_DYNAMIC = 0.7
VN_LIMIT = 1.4             # max change per frame and band (log amplitude, ~12 dB): no harsh single frames


def vn_model():
    """The voice conversion trained on the Villager-News lines (tools/train_vn.py), or None."""
    global _VN, _VN_MISSING
    if _VN is None and not _VN_MISSING:
        path = os.path.join(os.path.dirname(__file__), "data", "vn_model.json")
        if not os.path.exists(path):
            _VN_MISSING = True
            return None
        with open(path) as fh:
            m = json.load(fh)
        for k in ("in_mean", "in_std", "out_mean", "out_std", "ap_delta"):
            m[k] = np.asarray(m[k], dtype=np.float64)
        m["W"] = [np.asarray(w, dtype=np.float64) for w in m["W"]]
        m["b"] = [np.asarray(b, dtype=np.float64) for b in m["b"]]
        n_mel, sr, nfft = m["n_mel"], m["sr"], m["nfft"]
        mel_max = 2595.0 * np.log10(1.0 + sr / 2 / 700.0)
        m["mel_freqs"] = 700.0 * (10 ** (np.linspace(0, mel_max, n_mel) / 2595.0) - 1.0)
        m["bin_freqs"] = np.arange(nfft // 2 + 1) * sr / nfft
        k = np.arange(n_mel)
        # orthonormal DCT-II basis (n_cep x n_mel): cep = D @ mel_values, mel_values = D.T @ cep (truncated)
        D = np.cos(np.pi * (k[None, :] + 0.5) * np.arange(m["n_cep"])[:, None] / n_mel) * np.sqrt(2.0 / n_mel)
        D[0] /= np.sqrt(2.0)
        m["D"] = D
        _VN = m
    return _VN


def _prosody():
    m = vn_model()
    return m.get("prosody") if m else None


def sentence_kind(text: str) -> str:
    """Sentence type as in tools/vn_prosody.py: '.', '?', '!', '!!', '!!!', '...'."""
    t = text.strip()
    n = t.count("!")
    if n:
        return "!" * min(3, n)
    if "..." in t or "…" in t:
        return "..."
    return "?" if t.endswith("?") else "."


def sentence_offset(text: str, villager: float = 0.82, caps: bool = False) -> float:
    """Pitch register of a sentence relative to the villager's median (semitones), learned per sentence type."""
    p = _prosody()
    if not p:
        return 0.0
    off = p["offsets_st"].get(sentence_kind(text), 0.0) + (p["offsets_st"].get("caps", 0.0) if caps else 0.0)
    return off * min(1.0, max(0.0, villager))


def tempo_factor(villager: float = 0.82) -> float:
    """How much longer the villagers take for the same sentence (applied to the TTS length scale)."""
    p = _prosody()
    return p["tempo"] ** min(1.0, max(0.0, villager)) if p else 1.0


# end of sentence: the last ~0.45 s glide to this many semitones above the middle of the sentence
# ("?" clearly up, "!" a little; the villager voice on its own falls ~8 semitones at every sentence end)
END_RISE = {"?": 4.0, "!": 1.0, "!!": 1.5, "!!!": 2.0}
END_RISE_S = 0.45
# speech voices: (pitch shift in semitones, formant factor) – formants move with the pitch so the
# deep/high voice sounds like another (bigger/smaller) villager, not like a tape at another speed
SPEECH_STYLES = {"villager": (0.0, 1.0), "tief": (-5.0, 0.90), "hoch": (5.0, 1.10), "baby": (9.0, 1.18)}


def end_rise(text: str) -> float:
    return END_RISE.get(sentence_kind(text), 0.0)


def _apply_end_rise(f0: np.ndarray, rise_st: float, frame_s: float) -> np.ndarray:
    """Let the last voiced stretch glide up to ``rise_st`` semitones above the sentence middle."""
    voiced = np.flatnonzero(f0 > 0)
    if rise_st is None or rise_st == 0.0 or len(voiced) < 10:
        return f0
    mid = float(np.median(f0[voiced[len(voiced) // 4: 3 * len(voiced) // 4]]))
    goal = mid * 2.0 ** (rise_st / 12.0)
    last = voiced[-1]
    n = int(END_RISE_S / frame_s)
    first = max(0, last - n)
    start_f = f0[voiced[voiced >= first][0]]
    out = f0.copy()
    for i in range(first, last + 1):
        if out[i] > 0:
            r = (i - first) / max(1, last - first)
            line = start_f * (goal / start_f) ** r            # glide from where it is to the goal
            w = min(1.0, 1.5 * r) ** 1.2                      # take over smoothly
            out[i] = np.exp((1 - w) * np.log(out[i]) + w * np.log(line))
    return out


def restyle(speech: np.ndarray, sr_in: int, out_sr: int = 44100, shift_st: float = 0.0, formant: float = 1.0,
            rise_st: float = 0.0) -> np.ndarray:
    """Light touch for a voice that already is a villager: pitch shift, formant factor, end-of-sentence rise.

    Unchanged speech is only resampled (no resynthesis, best quality)."""
    x = np.asarray(speech, dtype=np.float64)
    if abs(shift_st) > 1e-3 or abs(formant - 1.0) > 1e-3 or abs(rise_st) > 1e-3:
        if sr_in != WORK_SR:
            g = np.gcd(sr_in, WORK_SR)
            x = resample_poly(x, WORK_SR // g, sr_in // g)
        sr_in = WORK_SR
        x = np.ascontiguousarray(x)
        # low floor: the creaky sentence ends (~50 Hz) must count as voiced, or they would not rise
        f0, t = pw.harvest(x, WORK_SR, f0_floor=40.0, f0_ceil=700.0, frame_period=FRAME_MS)
        f0 = pw.stonemask(x, f0, t, WORK_SR)
        sp = pw.cheaptrick(x, f0, t, WORK_SR, fft_size=NFFT_SP)
        ap = pw.d4c(x, f0, t, WORK_SR, fft_size=NFFT_SP)
        f0 = _apply_end_rise(f0 * 2.0 ** (shift_st / 12.0), rise_st, FRAME_MS / 1000.0)
        if abs(formant - 1.0) > 1e-3:
            n_bins = sp.shape[1]
            src = np.arange(n_bins) / formant
            sp = np.array([np.interp(src, np.arange(n_bins), row, right=row[-1]) for row in sp])
            ap = np.array([np.interp(src, np.arange(n_bins), row, right=row[-1]) for row in ap])
        x = pw.synthesize(np.ascontiguousarray(f0), np.ascontiguousarray(sp), np.ascontiguousarray(ap), WORK_SR, FRAME_MS)
    if out_sr != sr_in:
        g = np.gcd(out_sr, sr_in)
        x = resample_poly(x, out_sr // g, sr_in // g)
    return x


def _vn_envelope_gain(la: np.ndarray, voiced: np.ndarray, m: dict) -> np.ndarray:
    """Per-frame log-amplitude gain (frames x bins) from the trained envelope net (level c0 left out)."""
    mel_vals = np.array([np.interp(m["mel_freqs"], m["bin_freqs"], row) for row in la])
    cep = mel_vals @ m["D"].T
    n, ctx, nc = len(cep), m["ctx"], m["n_cep"]
    idx = np.clip(np.arange(n)[:, None] + np.arange(-ctx, ctx + 1)[None, :], 0, n - 1)
    h = (cep[idx].reshape(n, -1) - m["in_mean"]) / m["in_std"]
    for i, (W, b) in enumerate(zip(m["W"], m["b"])):
        h = h @ W + b
        if i < len(m["W"]) - 1:
            h = np.tanh(h)
    pred = h * m["out_std"] + m["out_mean"]
    d = pred - cep
    d[:, 0] = 0.0
    if voiced.any():
        # the net's frame-by-frame change is partly over-smoothed (blurs the sounds): keep the average voiced
        # change fully and VN_DYNAMIC of the rest (tested on held-out lines: same word error rate as plain)
        mean = d[voiced].mean(axis=0)
        d = mean + VN_DYNAMIC * (d - mean)
        d[~voiced] = mean                  # unvoiced frames (s, f, pauses): the average voiced change
    k = np.ones(3) / 3                     # light temporal smoothing
    d = np.apply_along_axis(lambda c: np.convolve(np.pad(c, 1, mode="edge"), k, mode="valid"), 0, d)
    g_mel = np.clip(d @ m["D"], -VN_LIMIT, VN_LIMIT)
    return np.array([np.interp(m["bin_freqs"], m["mel_freqs"], row) for row in g_mel])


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
            squeak: float = 1.0, hm: float = 0.6, rise_st: float = 0.0) -> np.ndarray:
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
    m = vn_model()
    w = min(1.0, v)

    # ---- pitch: higher register, wider melody (learned from the Villager-News lines when the model is there)
    if voiced.any():
        med = float(np.median(f0[voiced]))
        st = np.zeros(len(f0))
        st[voiced] = 12 * np.log2(f0[voiced] / med)
        good = np.flatnonzero(voiced)
        st = np.interp(np.arange(len(f0)), good, st[good])
        if m is not None and "prosody" in m:
            pr = m["prosody"]
            target = pr["register_hz"] * 2.0 ** ((squeak - 1.0) * 0.5 + pr.get("register_calib_st", 0.0) / 12.0)
            spread = m["prosody"]["melody"]
        elif m is not None:
            target = np.exp(m["f0"]["tgt_mean"]) * 2.0 ** ((squeak - 1.0) * 0.5)
            spread = m["f0"]["tgt_std"] / m["f0"]["src_std"]
        else:
            target = REF_F0 * 2.0 ** ((squeak - 1.0) * 0.5)
            spread = REF_MELODY
        reg = np.exp((1 - w) * np.log(med) + w * np.log(target))
        gain = 1.0 + (spread - 1.0) * w * variety
        f0_new = reg * 2.0 ** ((gain * st + shift_st) / 12.0)
        sm = np.convolve(np.pad(f0_new, 2, mode="edge"), np.ones(5) / 5, mode="valid")
        if hm > 0:                      # slight, slow-ish pitch roughness (jitter ~1.5 % at hm=1)
            rng = np.random.default_rng(seed + 7)
            jit = np.convolve(rng.standard_normal(len(sm) + 4), np.ones(3) / 3, mode="same")[2:-2]
            sm = sm * (1.0 + 0.02 * hm * min(1.0, v) * jit)
        f0 = _apply_end_rise(np.where(voiced, np.clip(sm, 60.0, 900.0), 0.0), rise_st, FRAME_MS / 1000.0)

    # ---- spectrum: the trained envelope mapping (fallback: the reference long-term spectrum as EQ)
    if m is not None:
        sp2 = sp * np.exp(2.0 * w * _vn_envelope_gain(0.5 * np.log(sp + 1e-12), voiced, m))
    else:
        sp2 = sp * np.exp(2.0 * _eq_gain(sp, voiced, w))[None, :]
    if hm > 0:                          # 'hmm': nasal murmur at ~270 Hz and ~1.1 kHz, anti-resonance near 600 Hz
        fq = np.arange(sp.shape[1]) / (sp.shape[1] - 1) * (sr / 2)
        g = (0.55 * np.exp(-0.5 * ((fq - 270.0) / 90.0) ** 2) + 0.4 * np.exp(-0.5 * ((fq - 1100.0) / 280.0) ** 2)
             - 0.35 * np.exp(-0.5 * ((fq - 650.0) / 120.0) ** 2))
        sp2 = sp2 * np.exp(2.0 * hm * min(1.0, v) * g)[None, :]

    freq = np.arange(n_bins := ap.shape[1]) / (n_bins - 1) * (sr / 2)
    if m is not None:                   # learned breathiness per band
        e = m["ap_edges"]
        delta = m["ap_delta"][np.clip(np.searchsorted(e, freq, side="right") - 1, 0, len(m["ap_delta"]) - 1)]
        ap2 = np.clip(ap + delta[None, :] * w, 0.0, 0.999)
    else:
        delta = np.interp(freq, [b[0] for b in AP_BANDS], [b[1] for b in AP_BANDS])
        ap2 = np.clip(ap + delta[None, :] * AP_STRENGTH * w, 0.0, 0.999)
    if hm > 0:                          # a husky edge in the low harmonics
        ap2 = np.clip(ap2 + (0.10 * hm * min(1.0, v)) * np.exp(-freq / 1500.0)[None, :], 0.0, 0.999)

    y = pw.synthesize(np.ascontiguousarray(f0), np.ascontiguousarray(sp2), np.ascontiguousarray(ap2), sr, FRAME_MS)
    if out_sr != sr:
        g = np.gcd(out_sr, sr)
        y = resample_poly(y, out_sr // g, sr // g)
    return y
