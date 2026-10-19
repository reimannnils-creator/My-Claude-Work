"""Source-filter synthesizer.

    glottal pulses (+ aspiration) --> cascade of formant resonators
                                       with a nasal notch  ---------+
    glottal pulses ----------------> nasal resonators (murmur)  ----+--> mix
    noise -------------------------> frication band-pass  ---------+

The vocal tract filters are re-computed every control frame (see ``tracks``),
the glottal source is generated for the whole utterance at once.
"""

from __future__ import annotations

import numpy as np
from scipy.signal import sosfilt

from .tracks import FRAME_S, Tracks
from .voice import Voice

# Fixed upper formants / nasal tract (adult male reference, Hz)
F5 = 4300.0
NASAL_POLE = 265.0
NASAL_POLE_BW = 90.0
NASAL_POLE2 = 1050.0
NASAL_POLE2_BW = 230.0
NOTCH_F = 880.0
NOTCH_BW = 260.0


# --------------------------------------------------------------------- filters
def _res(f, bw, sr):
    """Klatt resonator (unity gain at DC) as SOS rows; accepts arrays."""
    f = np.clip(f, 30.0, 0.46 * sr)
    bw = np.maximum(bw, 12.0)
    r = np.exp(-np.pi * bw / sr)
    c = -r * r
    b = 2.0 * r * np.cos(2.0 * np.pi * f / sr)
    a = 1.0 - b - c
    z = np.zeros_like(a)
    o = np.ones_like(a)
    return np.stack([a, z, z, o, -b, -c], axis=-1)


def _anti(f, bw, sr):
    """Anti-resonator (zero pair) with unity gain at DC."""
    f = np.clip(f, 30.0, 0.46 * sr)
    bw = np.maximum(bw, 12.0)
    r = np.exp(-np.pi * bw / sr)
    c = -r * r
    b = 2.0 * r * np.cos(2.0 * np.pi * f / sr)
    a = 1.0 - b - c
    z = np.zeros_like(a)
    o = np.ones_like(a)
    return np.stack([o / a, -b / a, -c / a, o, z, z], axis=-1)


def _lowpass1(fc, sr):
    p = np.exp(-2.0 * np.pi * np.clip(fc, 20.0, 0.45 * sr) / sr)
    z = np.zeros_like(p)
    o = np.ones_like(p)
    return np.stack([1.0 - p, z, z, o, -p, z], axis=-1)


# --------------------------------------------------------------- glottal source
def _smooth_noise(rng, n, sr, cutoff):
    """Unit-variance low-pass noise (one-pole) for jitter/shimmer."""
    w = rng.standard_normal(n)
    p = np.exp(-2.0 * np.pi * cutoff / sr)
    y = sosfilt(np.array([[1 - p, 0, 0, 1, -p, 0]]), w)
    return y / (np.std(y) + 1e-9)


def glottal_derivative(f0, oq, creak, jitter, rng, sr):
    """Rosenberg-style glottal flow derivative with jitter and vocal fry.

    ``f0``/``oq``/``creak`` are per-sample arrays. Returns ``(derivative, flow, phase)``.
    """
    n = len(f0)
    j_slow = _smooth_noise(rng, n, sr, 6.0) * 0.004          # intonation micro-drift
    j_fast = _smooth_noise(rng, n, sr, 90.0) * jitter         # cycle-to-cycle jitter
    f = f0 * (1.0 + j_slow + j_fast * (1.0 + 5.0 * creak))
    phase = np.cumsum(f) / sr + rng.random()
    p = phase - np.floor(phase)
    cyc = np.floor(phase)

    tp = oq * 0.62
    tn = oq * 0.38
    flow = np.zeros(n)
    m1 = p < tp
    m2 = (~m1) & (p < tp + tn)
    flow[m1] = 0.5 * (1.0 - np.cos(np.pi * p[m1] / tp[m1]))
    flow[m2] = np.cos(0.5 * np.pi * (p[m2] - tp[m2]) / tn[m2])
    d = np.diff(flow, prepend=flow[0]) * sr / np.maximum(f, 1.0)   # per-cycle units
    # vocal fry: alternate cycles weaker (period doubling)
    d *= 1.0 - 0.55 * creak * (cyc % 2)
    return d, flow, phase


# ------------------------------------------------------------------- the render
def render(tr: Tracks, voice: Voice, sr: int, seed: int = 0) -> np.ndarray:
    """Render control tracks to a mono float64 signal in [-inf, inf]."""
    rng = np.random.default_rng(seed)
    ch = tr.finalize()
    hop = max(8, int(round(sr * FRAME_S)))
    nf = tr.n
    n = nf * hop

    fr = np.arange(nf)
    sample_pos = (np.arange(n) + 0.5) / hop - 0.5

    def per_sample(name):
        return np.interp(sample_pos, fr, ch[name])

    # -- source ------------------------------------------------------------
    pitch = per_sample("pitch")
    f0 = voice.base_f0 * np.power(2.0, pitch / 12.0)
    creak = np.clip(per_sample("creak") + voice.creak, 0.0, 1.0)
    oq = np.clip(per_sample("oq") * (voice.open_quotient / 0.62), 0.3, 1.0)
    src, flow, phase = glottal_derivative(f0, oq, creak, voice.jitter, rng, sr)
    # the originals have almost nothing between f0 and ~500 Hz: pulses *and* noise are
    # high-passed steeply, only the tone at f0 (h1) stays below
    hp_sos = _highpass2(voice.source_hp * voice.base_f0, sr, order=6) if voice.source_hp > 0.0 else None
    if hp_sos is not None:
        src = sosfilt(hp_sos, src)

    av = per_sample("av")
    growl = np.clip(per_sample("growl") + voice.growl, 0.0, 0.95)
    grate = per_sample("growl_rate")
    gphase = np.cumsum(grate) / sr
    am = 1.0 - growl * (0.5 + 0.5 * np.cos(2.0 * np.pi * gphase))
    shim = 1.0 + voice.shimmer * _smooth_noise(rng, n, sr, 40.0)
    voiced = src * av * am * shim
    if voice.h1 > 0.0:
        # the tone only exists near the resting pitch: steep roll-off above ``h1_cut * base_f0``
        h1_gain = 1.0 / np.sqrt(1.0 + (f0 / (voice.h1_cut * voice.base_f0)) ** 6)
        voiced = voiced + voice.h1 * h1_gain * np.sin(2.0 * np.pi * phase) * av * am * shim

    breath = voice.breathiness
    noise = rng.standard_normal(n)
    ah = per_sample("ah")
    # aspiration: bursts of breath plus a little steady breath under the voicing
    asp = noise * (ah * 1.0 + av * breath * 0.12 * (0.4 + 0.6 * flow))
    if hp_sos is not None:
        asp = sosfilt(hp_sos, asp)
    exc = voiced + asp

    # -- vocal tract (cascade, per frame) ----------------------------------
    t = voice.tract
    f1 = ch["f1"] * t
    f2 = ch["f2"] * t
    f3 = ch["f3"] * t
    f4 = ch["f4"] * t
    nas = np.clip(ch["nasal"], 0.0, 1.0)
    clo = np.clip(ch["closure"], 0.0, 1.0)
    b1 = ch["b1"] * (1.0 + 1.1 * nas)
    b2 = ch["b2"] * (1.0 + 0.5 * nas)
    tilt = ch["tilt"] * voice.brightness * (1.0 - 0.72 * clo)

    notch_bz = NOTCH_BW * (1.0 - nas) + 45.0 * nas
    if voice.lf_notch > 0.0:
        lf = [_anti(np.full(nf, voice.lf_notch * t), np.full(nf, voice.lf_notch_bw), sr),
              _res(np.full(nf, voice.lf_notch * t), np.full(nf, 3.0 * voice.lf_notch_bw + 60.0), sr)]
    else:
        lf = []
    sos_main = np.stack([
        _lowpass1(tilt, sr),
        *lf,
        _res(f1, b1, sr),
        _res(f2, b2, sr),
        _res(f3, voice.bw3 + 0 * f3, sr),
        _res(f4, voice.bw4 + 0 * f4, sr),
        _res(np.full(nf, voice.f5 * t), np.full(nf, voice.bw5), sr),
        _anti(np.full(nf, NOTCH_F * t), notch_bz, sr),
        _res(np.full(nf, NOTCH_F * t), np.full(nf, NOTCH_BW), sr),
    ], axis=1)                                                 # (nf, 8, 6)
    sos_nas = np.stack([
        _res(np.full(nf, NASAL_POLE * t), np.full(nf, NASAL_POLE_BW), sr),
        _res(np.full(nf, NASAL_POLE2 * t), np.full(nf, NASAL_POLE2_BW), sr),
    ], axis=1)

    af = ch["af"]
    ffc = ch["ffc"]
    sos_fric = np.stack([
        _res(ffc, ffc * 0.55, sr),
    ], axis=1)

    main_gain = 1.0 - 0.9 * clo
    nasal_gain = (0.55 * nas + 0.5 * clo) * 3.2

    y_main = np.empty(n)
    y_nas = np.empty(n)
    y_fric = np.empty(n)
    zi_m = np.zeros((sos_main.shape[1], 2))
    zi_n = np.zeros((sos_nas.shape[1], 2))
    zi_f = np.zeros((sos_fric.shape[1], 2))
    fric_noise = np.diff(rng.standard_normal(n + 1))          # tilted up: sounds like "ss"
    voiced_only = voiced
    for i in range(nf):
        sl = slice(i * hop, (i + 1) * hop)
        y_main[sl], zi_m = sosfilt(sos_main[i], exc[sl], zi=zi_m)
        y_nas[sl], zi_n = sosfilt(sos_nas[i], voiced_only[sl], zi=zi_n)
        y_fric[sl], zi_f = sosfilt(sos_fric[i], fric_noise[sl], zi=zi_f)

    gm = np.interp(sample_pos, fr, main_gain)
    gn = np.interp(sample_pos, fr, nasal_gain)
    gf = np.interp(sample_pos, fr, af)
    y = y_main * gm + y_nas * gn * 0.5 + y_fric * gf * 0.6

    # broadband noise floor under all voiced/breathy activity (recording grit)
    if voice.floor > 0.0:
        act = np.clip(np.interp(sample_pos, fr, ch["av"] + ch["ah"] + ch["af"]), 0.0, 1.0)
        grit = per_sample("grit")
        floor_noise = rng.standard_normal(n)
        floor_noise = sosfilt(hp_sos if hp_sos is not None else _highpass2(350.0 * voice.tract, sr),
                              floor_noise)
        y = y + voice.floor * grit * act * floor_noise

    # DC / rumble removal
    y = sosfilt(_dcblock(sr), y)

    if voice.chorus > 0.0:
        y = _chorus(y, sr, voice.chorus, rng)
    return y


def _highpass2(fc, sr, order=2):
    """Butterworth high-pass as SOS rows."""
    from scipy.signal import butter
    return butter(order, min(fc, 0.45 * sr) / (sr / 2.0), btype="highpass", output="sos")


def _dcblock(sr):
    r = np.exp(-2.0 * np.pi * 45.0 / sr)
    g = (1.0 + r) / 2.0
    return np.array([[g, -g, 0.0, 1.0, -r, 0.0]])


def _chorus(y, sr, amount, rng):
    """Add a slightly detuned, slowly drifting double of the voice."""
    n = len(y)
    t = np.arange(n) / sr
    lfo = 0.0035 * (1 + 0.3 * np.sin(2 * np.pi * 0.31 * t + rng.random() * 6.28))
    delay = (0.014 + lfo * np.sin(2 * np.pi * 0.63 * t)) * sr
    idx = np.arange(n) - delay
    idx = np.clip(idx, 0, n - 1)
    i0 = np.floor(idx).astype(int)
    i1 = np.minimum(i0 + 1, n - 1)
    fr = idx - i0
    dbl = y[i0] * (1 - fr) + y[i1] * fr
    return y * (1.0 - 0.3 * amount) + dbl * amount
