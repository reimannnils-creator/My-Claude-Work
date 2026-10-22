"""Builder A for song2: drums (trap kit + rock kit), tuned 808 bass and fx, all synthesized with numpy / scipy / pedalboard.

Outputs (stereo float32, structure.TOTAL_SAMPLES samples):  stems/drums.wav, stems/bass808.wav, stems/fx.wav
and work/kick_times.npy ([time_s, velocity] of every kick and 808 hit, merged within 25 ms), plus
work/kick_times_detail.npy ([time_s, velocity, is_kick, is_808, midi]).

    python a_drums.py                         render everything
    python a_drums.py --only chorus1,verse1   only those sections (rest silent) -> work/only_*.wav (+ only_mix.wav)
"""
import argparse
import sys
import zlib
from functools import lru_cache
from pathlib import Path

import numpy as np
from pedalboard import Compressor, HighShelfFilter, Pedalboard, PeakFilter, Reverb
from scipy.io import wavfile
from scipy.signal import butter, istft, oaconvolve, resample_poly, sosfilt, stft

sys.path.insert(0, str(Path(__file__).resolve().parent))
import structure as S

SR, BEAT, BAR, S16 = S.SR, S.BEAT, S.BAR, S.S16
NS = S.TOTAL_SAMPLES
DATA = Path("/tmp/claude-0/-home-user-My-Claude-Work/5499eaa0-05e3-580c-9777-18ac2159b91f/scratchpad/song2")
STEMS, WORK = DATA / "stems", DATA / "work"
SEED = 2025
DRUM_TRIM = .46


# ===================================================================== dsp helpers
def _rng(*key):
    return np.random.default_rng(zlib.crc32(repr(key).encode()))


_sos = {}


def _filt(kind, fc, order):
    key = (kind, round(fc), order)
    if key not in _sos:
        _sos[key] = butter(order, min(fc, SR / 2 - 300) / (SR / 2), kind, output="sos")
    return _sos[key]


def lp(x, fc, order=2):
    return sosfilt(_filt("low", fc, order), x, axis=0)


def hp(x, fc, order=2):
    return sosfilt(_filt("high", fc, order), x, axis=0)


def bp(x, lo, hi, order=2):
    return hp(lp(x, hi, order), lo, order)


def tv(n):
    return np.arange(n) / SR


def ex(t, tau):
    return np.exp(-t / tau)


def atk(n, a=.001):
    return np.minimum(1.0, np.arange(n) / max(1, a * SR))


def fade_end(x, ms=4.0):
    k = min(len(x), int(ms * .001 * SR))
    if k > 1:
        w = np.linspace(1, 0, k)
        x[-k:] *= w if x.ndim == 1 else w[:, None]
    return x


def norm(x, peak=.9):
    m = np.abs(x).max()
    return x * (peak / m) if m > 0 else x


def phase(f):
    return 2 * np.pi * np.cumsum(f) / SR


def pb(x, *plugins):
    y = Pedalboard(list(plugins))(np.ascontiguousarray(x.T.astype(np.float32)), SR)
    return np.asarray(y).T.copy()


def put(bus, x, t, gain=1.0, pan=.5):
    i = int(round(t * SR))
    if i >= len(bus) or i + len(x) <= 0:
        return
    if i < 0:
        x, i = x[-i:], 0
    n = min(len(x), len(bus) - i)
    x = x[:n]
    if x.ndim == 1:
        l, r = np.cos(pan * np.pi / 2) * 1.4142, np.sin(pan * np.pi / 2) * 1.4142
        bus[i:i + n, 0] += x * (gain * l)
        bus[i:i + n, 1] += x * (gain * r)
    else:
        bus[i:i + n] += x * gain


def mtof(m):
    return 440.0 * 2 ** ((np.asarray(m, float) - 69) / 12)


def sweep_noise(dur, f0, f1, bw_oct, floor, seed, curve=1.0):
    """Stereo noise through a moving resonant band (STFT mask); f0 -> f1 exponentially (up or down)."""
    n = int(dur * SR)
    out = []
    for ch in range(2):
        x = _rng("sweep", seed, ch).standard_normal(n)
        f, tt, Z = stft(x, SR, nperseg=2048, noverlap=1536)
        prog = np.clip(tt / dur, 0, 1) ** curve
        fc = f0 * (f1 / f0) ** prog
        lf = np.log2(np.maximum(f, 20))[:, None]
        mask = np.exp(-.5 * ((lf - np.log2(fc)[None, :]) / bw_oct) ** 2) + floor
        _, y = istft(Z * mask, SR, nperseg=2048, noverlap=1536)
        y = np.pad(y, (0, max(0, n - len(y))))[:n]
        out.append(y)
    y = np.stack(out, 1)
    return y / (np.abs(y).max() + 1e-9)


# ===================================================================== drum synthesis
def kick_trap(v, rr=0, fend=49.0):
    r = _rng("kt", rr)
    n = int(.42 * SR)
    t = tv(n)
    f = fend + 150 * ex(t, .018) + 60 * ex(t, .004)
    amp = atk(n, .0006) * (.8 * ex(t, .08) + .34 * ex(t, .22))
    body = np.tanh((2.3 + 1.0 * v) * np.sin(phase(f)) * amp)
    knock = np.sin(phase(105 + 90 * ex(t, .012))) * ex(t, .03) * .35
    click = bp(r.standard_normal(n), 1600, 6000) * ex(t, .0026) * .62 * (.5 + .5 * v)
    click += np.sin(2 * np.pi * 1800 * t) * ex(t, .003) * .2
    y = body * .85 + knock + click
    return fade_end(norm(y, .95), 8)


def kick_rock(v, rr=0, fend=54.0):
    r = _rng("kr", rr)
    n = int(.6 * SR)
    t = tv(n)
    f = fend + 90 * ex(t, .035) + 60 * ex(t, .006)
    amp = atk(n, .0008) * (.75 * ex(t, .11) + .38 * ex(t, .26))
    body = np.tanh(1.8 * np.sin(phase(f)) * amp)
    thump = np.sin(2 * np.pi * 88 * t + .3) * ex(t, .05) * .35
    beater = bp(r.standard_normal(n), 1400, 5200) * ex(t, .0055) * .85 + bp(r.standard_normal(n), 700, 2200) * ex(t, .012) * .3
    y = body * .85 + thump + beater * (.6 + .4 * v)
    return fade_end(norm(y, .95), 8)


def snare_trap(v, rr=0, pitch=0.0):
    r = _rng("st", rr)
    n = int(.5 * SR)
    t = tv(n)
    f = (182 + 70 * ex(t, .014)) * (1 + .3 * pitch)
    tone = np.sin(phase(f)) * ex(t, .062) * (.55 + .4 * v)
    tone2 = np.sin(2 * np.pi * 335 * (1 + .3 * pitch) * t) * ex(t, .04) * .22
    thwack = np.sin(phase(520 * (1 + .6 * ex(t, .008)))) * ex(t, .012) * .3 * v
    noise = lp(bp(r.standard_normal(n), 450, 7000), 2600, 1) * 1.9 * ex(t, .078) * (.5 + .45 * v)
    crack = bp(r.standard_normal(n), 2200, 7500) * ex(t, .011) * .55 * (.5 + .5 * v)
    snap = bp(r.standard_normal(n), 3500, 9500) * ex(t, .0032) * .7 * v
    y = np.tanh(1.5 * (tone + tone2 + thwack + noise + crack + snap))
    return fade_end(norm(y, .92), 10)


def clap(v, rr=0):
    r = _rng("cl", rr)
    n = int(.4 * SR)
    t = tv(n)
    y = np.zeros(n)
    for off in (0, .0085 + .002 * r.random(), .0175 + .003 * r.random(), .029 + .003 * r.random()):
        i = int(off * SR)
        y[i:] += bp(r.standard_normal(n - i), 900, 3600) * ex(tv(n - i), .0085) * (.8 + .4 * r.random())
    y += bp(r.standard_normal(n), 1000, 2700) * ex(t, .06) * .5 * (t > .028)
    return fade_end(norm(y, .85), 10)


def snare_rock(v, rr=0, pitch=0.0):
    r = _rng("sr", rr)
    n = int(.75 * SR)
    t = tv(n)
    f = (206 + 60 * ex(t, .011)) * (1 + .25 * pitch)
    tone = np.sin(phase(f)) * ex(t, .105) * (.6 + .4 * v)
    tone2 = np.sin(2 * np.pi * 345 * t) * ex(t, .06) * .3
    tone3 = np.sin(2 * np.pi * 490 * t) * ex(t, .035) * .12
    wires = lp(bp(r.standard_normal(n), 450, 8000), 3000, 1) * 1.8 * (.45 * ex(t, .05) + .55 * ex(t, .17)) * (.4 + .6 * v)
    sizzle = bp(r.standard_normal(n), 3000, 6500) * ex(t, .09) * .18 * v
    stick = bp(r.standard_normal(n), 1800, 7000) * ex(t, .0028) * .6
    crack = bp(r.standard_normal(n), 2500, 8000) * ex(t, .013) * .5 * (.5 + .5 * v)
    snap = bp(r.standard_normal(n), 3500, 9500) * ex(t, .003) * .6 * v
    y = np.tanh(1.4 * (tone + tone2 + tone3 + wires * .85 + sizzle + stick + crack + snap))
    return fade_end(norm(y, .92), 12)


@lru_cache(maxsize=None)
def hat_sample(tau_ms, vq, pq, rr, length_ms):
    tau, v, pitch = tau_ms / 1000, vq / 8, pq / 3
    n = int(length_ms / 1000 * SR)
    r = _rng("hat", tau_ms, pq, rr)
    os_ = 4
    t4 = np.arange(n * os_) / (SR * os_)
    base = np.array([205.3, 304.4, 369.6, 522.7, 540.0, 800.0]) * (2.0 + .7 * pitch) * (1 + .02 * r.standard_normal())
    sq = np.zeros(n * os_)
    for f, p in zip(base, r.random(6)):
        sq += np.sign(np.sin(2 * np.pi * (f * t4 + p)))
    metal = hp(resample_poly(sq, 1, os_) / 6, 6000 + 1800 * pitch, 4)
    noise = hp(r.standard_normal(n), 6500 + 1500 * pitch, 4)
    t = tv(n)
    env = (1 - np.exp(-t / .0007)) * np.exp(-t / tau)
    y = (metal * .9 + noise * .6) * env
    y = lp(y, 8000 + 4500 * v, 2)
    return fade_end(norm(y, .8), 6).astype(np.float32)


def rim(v, rr=0):
    r = _rng("rim", rr)
    n = int(.12 * SR)
    t = tv(n)
    y = np.sin(2 * np.pi * 1720 * t) * ex(t, .004) * .55 + np.sin(2 * np.pi * 810 * t) * ex(t, .012) * .5
    y += bp(r.standard_normal(n), 1500, 6000) * ex(t, .003) * .6
    return fade_end(norm(y, .8), 5)


def perc_wood(v, rr=0):
    n = int(.25 * SR)
    t = tv(n)
    f = 560 * (1 + .1 * ex(t, .02))
    y = np.sin(phase(f)) * ex(t, .045) + .35 * np.sin(2 * np.pi * 1.5 * 560 * t) * ex(t, .02)
    y += bp(_rng("pw", rr).standard_normal(n), 1200, 5000) * ex(t, .002) * .3
    return fade_end(norm(y, .75), 8)


def perc_conga(v, rr=0):
    n = int(.4 * SR)
    t = tv(n)
    f = 255 + 90 * ex(t, .02)
    y = np.sin(phase(f)) * ex(t, .09) + .25 * np.sin(2 * np.pi * 2.1 * 255 * t) * ex(t, .03)
    y += bp(_rng("pc", rr).standard_normal(n), 700, 3500) * ex(t, .004) * .35
    return fade_end(norm(y, .75), 8)


def shaker(v, rr=0):
    n = int(.12 * SR)
    t = tv(n)
    y = bp(_rng("sh", rr).standard_normal(n), 4800, 12500) * atk(n, .006) * ex(t, .022)
    return fade_end(norm(y, .7), 6)


def tom(f0, v, rr=0):
    r = _rng("tom", int(f0), rr)
    n = int(.75 * SR)
    t = tv(n)
    f = f0 * (1 + .55 * ex(t, .035))
    y = np.sin(phase(f)) * (.7 * ex(t, .13) + .4 * ex(t, .32)) * atk(n, .001)
    y += .18 * np.sin(2 * np.pi * 1.58 * f0 * t) * ex(t, .06)
    y += bp(r.standard_normal(n), 1200, 5500) * ex(t, .005) * .35
    return fade_end(norm(np.tanh(1.3 * y), .9), 12)


@lru_cache(maxsize=None)
def crash_sample(rr=0, dur=4.2):
    n = int(dur * SR)
    t = tv(n)
    out = []
    for ch in range(2):
        r = _rng("crash", rr, ch)
        low = bp(r.standard_normal(n), 1400, 5200) * ex(t, 1.3)
        high = bp(r.standard_normal(n), 5200, 11000) * ex(t, .4) * .8
        os_ = 2
        t2 = np.arange(n * os_) / (SR * os_)
        base = 310 * np.array([1, 1.34, 1.77, 2.26, 2.89, 3.67, 4.37, 5.2]) * (1 + .01 * ch)
        sq = np.zeros(n * os_)
        for f, p in zip(base, r.random(8)):
            sq += np.sign(np.sin(2 * np.pi * (f * t2 + p)))
        metal = hp(resample_poly(sq, 1, os_) / 8, 2500, 2) * (.5 * ex(t, .9) + .5 * ex(t, .25))
        y = (low * .55 + high * .45 + metal * .45) * (1 - np.exp(-t / .002))
        out.append(lp(y, 12000, 2))
    y = np.stack(out, 1)
    return fade_end(norm(y, .8), 30).astype(np.float32)


def key_click(kind, rr):
    """Keyboard key (up/down clicks + case thock)."""
    r = _rng("key", kind, rr)
    n = int(.09 * SR)
    t = tv(n)
    f0 = {"key": 260, "space": 160, "enter": 130}[kind] * (1 + .12 * r.standard_normal())
    thock = np.sin(2 * np.pi * f0 * t * (1 - .15 * t / .02).clip(.7)) * ex(t, .011 if kind != "key" else .008)
    click = bp(r.standard_normal(n), 1800, 7500) * ex(t, .0017)
    body = bp(r.standard_normal(n), 400, 1500) * ex(t, .007) * .45
    y = thock * .55 + click * .7 + body
    up = np.zeros(n)
    i = int(.075 * SR)
    m = min(n - i, int(.01 * SR))
    up[i:i + m] = bp(r.standard_normal(m), 2500, 8000) * ex(tv(m), .0015) * .15
    return fade_end(norm(y + up, .8), 5)


def blink_tick():
    n = int(.03 * SR)
    t = tv(n)
    return norm(np.sin(2 * np.pi * 2350 * t) * ex(t, .006) * (1 - np.exp(-t / .0004)) + bp(_rng("bl").standard_normal(n), 2500, 6000) * ex(t, .002) * .3, .6)


def room_ir(rt60=.8, dur=1.4):
    n = int(dur * SR)
    t = tv(n)
    k = rt60 / 6.9
    out = []
    for ch in range(2):
        r = _rng("room", ch)
        z = r.standard_normal(n)
        ir = lp(z, 800) * ex(t, k * 1.3) * .6 + bp(z, 800, 5000) * ex(t, k) + hp(z, 5000) * ex(t, k * .45) * .35
        ir *= (1 - np.exp(-t / .006))
        for d, a in ((.0063, .8), (.0111, .6), (.0172, .5), (.0243, .4), (.0331, .3), (.044, .25)):
            ir[int((d + .0004 * ch) * SR)] += a * (1 if r.random() > .5 else -1) * 3
        out.append(ir)
    ir = np.stack(out, 1)
    return ir / np.sqrt((ir ** 2).sum(0, keepdims=True))


# ===================================================================== fx synthesis
def fx_riser(dur, level=1.0, seed=0):
    n = int(dur * SR)
    t = np.linspace(0, 1, n)
    noise = sweep_noise(dur, 350, 11000, 1.0, .05, seed, 1.3) * (t ** 2.1)[:, None]
    f = 220 * 2 ** (t * 3.2)
    tone = np.stack([np.sin(phase(f * 1.004)), np.sin(phase(f * .996) + 1.0)], 1) * (t ** 2.6 * .13)[:, None]
    tone = lp(tone, 3500)
    y = hp(noise * .75 + tone, 250)
    y *= np.minimum(1, np.arange(n)[:, None] / (.05 * SR))
    fade_end(y, 6)
    return y * level


def fx_impact(level, root_hz, seed=0):
    n = int(3.2 * SR)
    t = tv(n)
    f = root_hz * (1 + 1.6 * ex(t, .09))
    boom = np.tanh(1.5 * np.sin(phase(f)) * ex(t, .75)) * (1 - ex(t, .004))
    sw = sweep_noise(2.0, 9500, 260, 1.1, .12, 100 + seed, 1.0)
    sw = np.pad(sw, ((0, n - len(sw)), (0, 0))) * (ex(t, .45) * (1 - ex(t, .002)))[:, None]
    sw = pb(hp(sw, 180), Reverb(room_size=.75, damping=.5, wet_level=.45, dry_level=.8, width=1.0))
    y = boom[:, None] * .5 + sw * .38
    return fade_end(y, 40) * level


def fx_downsweep(dur=1.2, level=1.0, seed=0):
    y = sweep_noise(dur, 7000, 250, 1.0, .06, 300 + seed, 1.0)
    n = len(y)
    t = np.linspace(0, 1, n)
    y = hp(y, 200) * ((1 - t) ** 1.6 * (1 - np.exp(-np.arange(n) / (.006 * SR))))[:, None]
    return fade_end(y, 10) * level


def fx_reverse_crash(dur=2.0, level=1.0, rr=0):
    c = crash_sample(rr)[:int(dur * SR)][::-1].copy()
    c = hp(c, 1200)
    n = len(c)
    c *= (np.linspace(0, 1, n) ** 1.3)[:, None]
    return fade_end(c, 4) * level


def fx_tape_stop(root_midi=57, dur=1.6, level=1.0):
    n = int(dur * SR)
    t = np.linspace(0, 1, n)
    speed = (1 - t) ** 1.8 + .02
    y = np.zeros((n, 2))
    for i, m in enumerate((root_midi, root_midi + 3, root_midi + 7, root_midi + 12)):
        f = mtof(m) * speed
        for c, det in enumerate((.997, 1.003)):
            ph = phase(f * det)
            y[:, c] += (np.sin(ph) + .5 * np.sin(2 * ph) + .25 * np.sin(3 * ph)) * (.25 if i else .35)
    y = lp(y, 1800, 2) * ((1 - t) ** 1.2)[:, None]
    y *= np.minimum(1, np.arange(n)[:, None] / (.01 * SR))
    return fade_end(y, 20) * level


# ===================================================================== 808
def render_808(midi0, dur, vel, slides, h, drive, tau, rel, punch=True, pres=.12):
    """One sustained 808 voice: sine at midi0 with pitch glides (list of (t_rel, midi_target, glide_s)), soft clipped harmonics."""
    n = int((dur + rel) * SR) + 8
    t = tv(n)
    pc = np.full(n, float(midi0))
    cur = float(midi0)
    for ts, tgt, gl in slides:
        i0 = int(ts * SR)
        if i0 >= n:
            continue
        i1 = min(n, i0 + max(2, int(gl * SR)))
        x = np.linspace(0, 1, i1 - i0)
        pc[i0:i1] = cur + (tgt - cur) * (x * x * (3 - 2 * x))
        pc[i1:] = tgt
        cur = float(tgt)
    f = mtof(pc)
    if punch:
        f = f * (1 + .5 * ex(t, .010))
    os_ = 4
    fo = np.interp(np.arange(n * os_) / os_, np.arange(n), f)
    s = np.sin(2 * np.pi * np.cumsum(fo) / (SR * os_))
    shaped = np.tanh(drive * (s + .22 * s * s))
    x = (1 - h) * s + h * .8 * shaped
    x = x + pres * np.tanh(9 * s)
    y = resample_poly(x, 1, os_)[:n]
    y = y + .22 * bp(y, 220, 950, 2)
    # remove dc from the asymmetric shaper (slow high-pass)
    y = hp(y, 28, 2)
    env = np.minimum(1, t / .003) ** 1.0 * ex(t, tau)
    for ts, tgt, gl in slides:
        m = t >= ts
        env = env * (1 + .22 * np.where(m, np.exp(-(t - ts) / .09), 0.0))
    g = np.clip(1 - (t - dur) / rel, 0, 1)
    env = env * np.where(t > dur, g * g, 1.0)
    click = bp(_rng("808click", int(midi0)).standard_normal(n), 220, 1800) * ex(t, .005) * .22
    y = (y * env + click * env[0:1].clip(0, 1) * (t < .03)) * vel
    return y


# ===================================================================== patterns
def H(step, vel, kind="kb", ln=3, off=0, sl=0):
    """Kick/808 hit: step (16ths), velocity, kind (k kick, b 808, kb both), 808 length in 16ths, semitone offset ('n' = root of
    the next bar), slide flag (808 glides from the previous note instead of retriggering)."""
    return (step, vel, kind, ln, off, sl)


TP = {
    "A": [H(0, 1, "kb", 6), H(7, .8, "kb", 3), H(10, .9, "kb", 5)],
    "A2": [H(0, 1, "kb", 6), H(7, .8, "kb", 2), H(10, .9, "kb", 4), H(14, .65, "b", 2, 12, 1)],
    "B": [H(0, 1, "kb", 5), H(6, .8, "kb", 2), H(8, .65, "k"), H(10, .9, "kb", 6)],
    "C": [H(0, 1, "kb", 6), H(6, .65, "k"), H(8, .85, "kb", 2), H(11, .85, "kb", 5)],
    "D": [H(0, 1, "kb", 3), H(3, .7, "kb", 3), H(6, .85, "kb", 4), H(11, .9, "kb", 5)],
    "E": [H(0, 1, "kb", 6), H(7, .8, "kb", 3), H(10, .9, "kb", 2), H(12, .7, "b", 4, 7, 1)],
    "G": [H(0, 1, "kb", 10), H(10, .85, "kb", 3), H(14, .6, "b", 2, "n", 1)],
    "Z": [H(0, 1, "kb", 7), H(8, .9, "kb", 8)],
    "H1": [H(0, 1, "kb", 3), H(3, .75, "kb", 2), H(6, .85, "kb", 2), H(8, .7, "k"), H(10, .9, "kb", 3), H(13, .7, "kb", 1), H(14, .8, "kb", 2)],
    "H2": [H(0, 1, "kb", 5), H(5, .7, "kb", 1), H(6, .85, "kb", 2), H(10, .9, "kb", 3), H(11, .7, "k"), H(14, .85, "kb", 2, 7, 1)],
    "H3": [H(0, 1, "kb", 6), H(7, .8, "kb", 2), H(9, .7, "kb", 1), H(10, .95, "kb", 2), H(13, .75, "kb", 2, 12, 1)],
    "H4": [H(0, 1, "kb", 2), H(2, .7, "kb", 2), H(6, .85, "kb", 3), H(10, .9, "kb", 2), H(11, .7, "kb", 1), H(14, .8, "kb", 2)],
}
SEQ_TRAP = {
    "verse1": ["A", "A", "B", "Z", "A~", "C", "B", "E"],
    "verse2": ["C", "A2", "D", "G", "C", "A2", "D~", "E"],
    "verse3": ["H1", "H2", "H3", "G", "H4", "H2", "H3", "E"],
}
STY = {
    "verse1": dict(dens=.6, roll=.55, perc=0.0, shaker=0.0, clap=.5, ghost=.1, openh=.15, hv=.8, fill=1, sn=.92),
    "verse2": dict(dens=.85, roll=.85, perc=.6, shaker=.5, clap=.65, ghost=.3, openh=.3, hv=.9, fill=2, sn=.95),
    "verse3": dict(dens=1.0, roll=1.0, perc=.9, shaker=.7, clap=.85, ghost=.4, openh=.45, hv=1.0, fill=3, sn=1.0),
}
PROF808 = {  # harmonic mix, drive, decay tau, release, glide
    "trap": dict(h=.66, drive=4.4, tau=1.0, rel=.04, glide=.12),
    "hard": dict(h=.62, drive=4.4, tau=.85, rel=.035, glide=.1),
    "rock": dict(h=.5, drive=3.4, tau=1.8, rel=.05, glide=.14),
    "drop": dict(h=.6, drive=4.0, tau=1.7, rel=.2, glide=.2),
    "half": dict(h=.45, drive=3.0, tau=2.0, rel=.08, glide=.25),
    "fade": dict(h=.4, drive=3.0, tau=1.4, rel=.12, glide=.2),
    "build": dict(h=.55, drive=3.6, tau=1.0, rel=.04, glide=.1),
}


class Events:
    def __init__(self):
        self.d, self.b, self.f, self.s = [], [], [], []


def jit(rng, sigma_ms, bias_ms=0.0, clip_ms=14.0):
    return float(np.clip(bias_ms + rng.normal(0, sigma_ms), bias_ms - clip_ms, bias_ms + clip_ms)) * 1e-3


def root808(b):
    return S.root_midi(b["chord"], b["shift"], lo=29)


def next_root(tl, b):
    nb = tl[b["bar"] + 1] if b["bar"] + 1 < len(tl) else b
    return S.root_midi(nb["chord"], nb["shift"], lo=29)


def emit_pattern(ev, b, tl, rng, pat, kick_inst, prof, vs=1.0, sig=3.2, cut=16, tie=False, gain808=1.0):
    t0 = b["t0"]
    root = root808(b)
    P = PROF808[prof]
    first = True
    for step, vel, kind, ln, off, sl in pat:
        if step >= cut:
            continue
        t = t0 + step * S16 + jit(rng, sig)
        v = float(np.clip(vel * vs * (1 + rng.normal(0, .05)), .05, 1.15))
        tgt = next_root(tl, b) if off == "n" else root + off
        if "k" in kind:
            ev.d.append((t, kick_inst, v, .5, dict(fend=float(mtof(tgt if "b" in kind else root)))))
        if "b" in kind and gain808 > 0:
            slide = bool(sl) or (tie and first)
            ln_s = max(1, min(ln, cut - step)) * S16 * .97
            ev.b.append(dict(t=t, midi=int(tgt), len=ln_s, vel=v * gain808, slide=slide, glide=P["glide"] * (1.3 if tie and first else 1.0),
                             h=P["h"], drive=P["drive"], tau=P["tau"], rel=P["rel"]))
        first = False


def snare_clap(ev, t0, step, v, rng, clap_v, inst="snare_t", pitch=0.0, bias=5.0, sig=3.6):
    dt = jit(rng, sig, bias)
    ev.d.append((t0 + step * S16 + dt, inst, v, .5, dict(pitch=pitch)))
    if clap_v > 0:
        ev.d.append((t0 + step * S16 + dt + jit(rng, 1.5, 2.5), "clap", v * clap_v, .5 + rng.normal(0, .02), {}))


def swing_pos(p, amt=None):
    """16th swing: positions inside every pair of 16ths are warped so the second one lands at 2*amt (0.5 = straight)."""
    amt = S.SWING if amt is None else amt
    i = np.floor(p / 2) * 2
    f = p - i
    w = 2 * amt
    return float(i + (f * w if f < 1 else w + (f - 1) * (2 - w)))


def SW(ev, p):
    return swing_pos(p) if getattr(ev, "swing", False) else p


def hat_ev(ev, t0, pos, v, rng, kind="c", pitch=0.0, sig=4.5, drift=0.0, tau=None, pan=None, length=None, sw=True):
    if sw:
        pos = SW(ev, pos)
    t = t0 + pos * S16 + drift + jit(rng, sig)
    if kind == "o":
        kw = dict(tau=tau or 150, length=length or 600, pitch=pitch)
        inst = "hat_o"
    elif kind == "h":
        kw = dict(tau=tau or 60, length=length or 220, pitch=pitch)
        inst = "hat_o"
    else:
        tt = tau or (11 if v < .45 else 15 if v < .8 else 20)
        kw = dict(tau=tt, length=int(tt * 6 + 12), pitch=pitch)
        inst = "hat_c"
    if pan is None:
        ev.hp = not getattr(ev, "hp", False)
        pan = .5 + (.1 if ev.hp else -.1) + rng.normal(0, .03)
    ev.d.append((t, inst, float(np.clip(v * (1 + rng.normal(0, .06)), .05, 1.1)), float(pan), kw))


def roll_hats(ev, t0, start, kind, rng, shape="up", vmax=.9, vmin=.4, pitch_rise=False):
    """Hat roll starting at step `start` for one beat (kind 16 / tri / tri6 / r32 for half a beat)."""
    if kind == "r16":
        pos = [start + i for i in range(4)]
    elif kind == "tri":
        pos = [start + i * 4 / 3 for i in range(3)]
    elif kind == "tri6":
        pos = [start + i * 2 / 3 for i in range(6)]
    elif kind == "tri8":
        pos = [start + i * 2 / 3 for i in range(3)]
    elif kind == "tri12":
        pos = [start + i * 2 / 3 for i in range(12)]
    elif kind == "r8":
        pos = [start + i * .5 for i in range(8)]
    elif kind == "r32":
        pos = [start + i * .5 for i in range(4)]
    else:
        pos = [start, start + .5, start + 1]
    m = len(pos)
    for i, p in enumerate(pos):
        x = i / max(1, m - 1)
        w = {"up": x, "down": 1 - x, "arch": 1 - abs(2 * x - 1)}[shape]
        hat_ev(ev, t0, p, vmin + (vmax - vmin) * w, rng, "c", pitch=(x if pitch_rise else .3), sig=2.0, tau=11, sw=False)


ROLL_LEN = {"tri": 4, "tri6": 4, "r16": 4, "r32": 2, "stut": 2, "tri8": 2, "tri12": 8, "r8": 4}


def hats_trap(ev, b, rng, st, hard, last):
    t0, k = b["t0"], b["k"]
    drift = rng.normal(0, .002)
    hv = st["hv"]
    pool = ["tri", "r16", "tri6", "tri8", "stut"] + (["r32", "tri12", "r8"] if st["roll"] > .6 else [])
    shapes = ["up", "down", "arch"]
    regions = []   # (start step, kind, shape)
    if last:
        regions.append((12, "tri6" if st["fill"] >= 2 else "tri", "up"))
        if st["fill"] >= 2 and rng.random() < .7:
            regions.append((6, rng.choice(["tri8", "r32"]), "arch"))
    else:
        if rng.random() < st["roll"] * (1.0 if k % 2 else .6):
            regions.append((12, str(rng.choice(pool)), str(rng.choice(shapes))))
        if rng.random() < st["roll"] * .55:
            regions.append((6, str(rng.choice(["tri8", "r32", "stut"])), "arch"))
        if hard and rng.random() < .4:
            regions.append((2, str(rng.choice(["tri8", "stut"])), "arch"))
        if k % 4 == 3 and st["roll"] > .6 and rng.random() < .6:
            regions = [(8, "tri12", "up")]
    off_steps = set()
    for start, kind, shape in regions:
        off_steps |= set(range(int(start), int(start) + ROLL_LEN.get(kind, 2)))
    # accent templates for the 8th grid, one per bar so repeats differ
    acc = [(1.0, .55, .82, .55, .95, .55, .8, .62), (1.0, .5, .75, .6, .9, .5, .85, .55), (.95, .6, .8, .5, 1.0, .5, .75, .65)][int(rng.integers(0, 3))]
    if hard:
        for i in range(16):
            if i in off_steps:
                continue
            base = (1.0, .42, .68, .42)[i % 4] * (1.0 if i < 8 else .92)
            if i % 2 and rng.random() < .12:
                continue
            hat_ev(ev, t0, i, base * hv, rng, "c", drift=drift)
        if rng.random() < st["openh"] and not last and 10 not in off_steps:
            hat_ev(ev, t0, 10, .6 * hv, rng, "o", tau=130, length=420)
    else:
        for s in range(0, 16, 2):
            if s in off_steps:
                continue
            hat_ev(ev, t0, s, acc[s // 2] * hv, rng, "c", drift=drift)
        for s in range(1, 16, 2):
            if s in off_steps:
                continue
            if rng.random() < min(.9, st["dens"] * .62):
                hat_ev(ev, t0, s, (.22 + .16 * rng.random()) * hv, rng, "c", drift=drift, tau=10)
        if rng.random() < st["openh"] and not last and 14 not in off_steps:
            hat_ev(ev, t0, 14, .55 * hv, rng, "o", tau=120, length=380)
    for start, kind, shape in regions:
        roll_hats(ev, t0, start, kind, rng, shape, vmax=(.95 if hard else .9) * hv, vmin=.36 * hv, pitch_rise=(shape == "up"))


def fill_trap(ev, t0, level, rng, snare12=True):
    """Fill in the last beat. level 0 = small 2-bar-end pickup, 1..3 = bigger fills."""
    if level == 0:
        for s, v in ((14.5, .3), (15.5, .5)):
            ev.d.append((t0 + s * S16 + jit(rng, 2.5, 4), "snare_t", v, .5, {}))
        return
    if snare12:
        snare_clap(ev, t0, 12, .9, rng, .5)
    if level == 1:
        for s, v in ((13.5, .32), (14.5, .48), (15, .7)):
            ev.d.append((t0 + s * S16 + jit(rng, 2.5, 5), "snare_t", v, .5, dict(pitch=0)))
    elif level == 2:
        for i, s in enumerate((13, 14, 14.5, 15, 15.5)):
            ev.d.append((t0 + s * S16 + jit(rng, 2, 5), "snare_t", .4 + .12 * i, .5, dict(pitch=.08 * i)))
        ev.d.append((t0 + 15 * S16 + jit(rng, 2, 4), "kick_t", .85, .5, {}))
    else:
        for i, s in enumerate((13, 13.5, 14, 14.33, 14.67, 15, 15.33, 15.67)):
            ev.d.append((t0 + s * S16 + jit(rng, 1.5, 5), "snare_t", .35 + .08 * i, .5, dict(pitch=.1 * i)))
        ev.d.append((t0 + 14 * S16 + jit(rng, 2, 3), "kick_t", .9, .5, {}))
        ev.d.append((t0 + 15 * S16 + jit(rng, 2, 3), "kick_t", .95, .5, {}))


def gen_trap(ev, b, tl, rng):
    sec, k, n, t0 = b["section"], b["k"], b["n"], b["t0"]
    st = STY[sec]
    hard = b["arr"]["drums"] == "trap_hard"
    last = k == n - 1
    ev.swing = True
    name = SEQ_TRAP[sec][k]
    tie = name.endswith("~")
    pat = TP[name.rstrip("~")]
    mid_fill = (k % 4 == 3) and not last
    cut = 12 if (last or mid_fill) else 16
    emit_pattern(ev, b, tl, rng, pat, "kick_t", "hard" if hard else "trap", cut=cut, tie=tie, gain808=b["arr"]["bass808"])
    for step in (4, 12):
        if last and step == 12:
            continue
        snare_clap(ev, t0, step, st["sn"] - .05 * rng.random(), rng, st["clap"])
    if not last:
        if rng.random() < st["ghost"]:
            ev.d.append((t0 + SW(ev, 15) * S16 + jit(rng, 3, 4), "snare_t", .22 + .1 * rng.random(), .5, {}))
        if (hard or st["perc"] > .5) and rng.random() < .5:
            ev.d.append((t0 + SW(ev, 7) * S16 + jit(rng, 3, 4), "snare_t", .24, .5, {}))
        if hard and rng.random() < .4:
            ev.d.append((t0 + SW(ev, 9) * S16 + jit(rng, 3, 4), "snare_t", .2, .5, {}))
    if last:
        fill_trap(ev, t0, st["fill"], rng, snare12=True)
    elif mid_fill:
        fill_trap(ev, t0, min(2, st["fill"]), rng, snare12=False)
    elif k % 2 == 1:
        fill_trap(ev, t0, 0, rng)
    hats_trap(ev, b, rng, st, hard, last)
    # percussion layers
    if st["perc"] > 0:
        if rng.random() < st["perc"]:
            ev.d.append((t0 + SW(ev, 10 if k % 2 else 15) * S16 + jit(rng, 4), "rim", .35 + .15 * rng.random(), .62, {}))
        if rng.random() < st["perc"] * .7:
            ev.d.append((t0 + SW(ev, int(rng.choice([3, 11, 9]))) * S16 + jit(rng, 4), "conga", .4 + .2 * rng.random(), .35, {}))
        if hard and rng.random() < .5:
            ev.d.append((t0 + SW(ev, 7) * S16 + jit(rng, 4), "wood", .35, .65, {}))
    elif k % 4 == 3 and not last:
        ev.d.append((t0 + 14 * S16 + jit(rng, 4), "rim", .3, .6, {}))
    if st["shaker"] > 0 and not last:
        for s in range(16):
            if rng.random() < .85:
                v = (.5 if s % 4 == 0 else .3 if s % 2 == 0 else .2) * st["shaker"] * (1 + rng.normal(0, .15))
                ev.d.append((t0 + SW(ev, s) * S16 + jit(rng, 3, 3), "shaker", v, .3 + .4 * (s % 2) + rng.normal(0, .03), {}))


# ---- build (pre, bridge second half)
def gen_build(ev, b, tl, rng, idx, inten, bridge=False, prof="build"):
    t0 = b["t0"]
    g = b["arr"]["bass808"]
    pat_by_idx = {
        0: [H(0, .95, "kb", 6), H(10, .8, "kb", 4)],
        1: [H(0, .95, "kb", 6), H(6, .75, "k"), H(10, .85, "kb", 4)],
        2: [H(0, .95, "kb", 4), H(4, .75, "k"), H(8, .9, "kb", 4), H(12, .8, "k")],
        3: [H(0, 1.0, "kb", 8)],
    }
    emit_pattern(ev, b, tl, rng, pat_by_idx[idx], "kick_t", prof, vs=.9 + .1 * inten, gain808=g)
    hv = .7 + .3 * inten
    drift = rng.normal(0, .002)
    if idx == 0:
        for step in (4, 12):
            snare_clap(ev, t0, step, .85, rng, .5)
        if bridge:  # halftime feel carries on for the first bar of the build
            pass
        for s in range(0, 16, 2):
            hat_ev(ev, t0, s, (1.0 if s % 4 == 0 else .55) * hv * .85, rng, "c", drift=drift)
        if rng.random() < .6:
            hat_ev(ev, t0, 14, .5 * hv, rng, "o", tau=110, length=300)
    elif idx == 1:
        for step in (4, 12):
            snare_clap(ev, t0, step, .9, rng, .55)
        ev.d.append((t0 + 15 * S16 + jit(rng, 2, 5), "snare_t", .3, .5, {}))
        for s in range(0, 12, 2):
            hat_ev(ev, t0, s, (1.0 if s % 4 == 0 else .6) * hv, rng, "c", drift=drift)
        roll_hats(ev, t0, 12, "r16", rng, "up", vmax=.9 * hv, vmin=.45 * hv, pitch_rise=True)
        for s in (1, 5, 9):
            if rng.random() < .5:
                hat_ev(ev, t0, s, .25 * hv, rng, "c", drift=drift, tau=10)
    elif idx == 2:
        snare_clap(ev, t0, 4, .9, rng, .55)
        for i, s in enumerate((8, 10, 12, 14)):
            snare_clap(ev, t0, s, .5 + .1 * i, rng, .3 if i > 1 else 0, pitch=.1 * i)
        for s in range(16):
            v = (1.0 if s % 4 == 0 else .55 if s % 2 == 0 else .38) * hv * (.8 + .2 * s / 16)
            hat_ev(ev, t0, s, v, rng, "c", drift=drift, pitch=s / 20, tau=12)
    else:
        n16 = 16
        for i in range(n16):
            x = i / (n16 - 1)
            v = .32 + .68 * x ** 1.3
            ev.d.append((t0 + i * S16 + jit(rng, 1.4, 4 if i % 4 else 5), "snare_t", v * (.9 + .1 * inten), .5, dict(pitch=.55 * x)))
            if i % 4 == 0 or i > 8:
                ev.d.append((t0 + i * S16 + jit(rng, 1.5, 6), "clap", v * .4, .5, {}))
        # 32nd snare doubles on the last beat
        for j, s in enumerate((13.5, 14.5, 15.5)):
            ev.d.append((t0 + s * S16 + jit(rng, 1, 4), "snare_t", .75 + .08 * j, .5, dict(pitch=.7 + .1 * j)))
        for i in range(4):
            hat_ev(ev, t0, i * 4, .4 * hv, rng, "c", drift=drift, tau=14)
        for i in range(12):
            hat_ev(ev, t0, 4 + i * (12 / 12), (.35 + .6 * i / 11) * hv, rng, "c", pitch=i / 11, sig=1.0, tau=11)
        ev.d.append((t0 + 8 * S16 + jit(rng, 2), "kick_t", .6, .5, {}))


# ---- rock chorus
RP = {
    "A": [H(0, 1, "kb", 6), H(6, .85, "kb", 2), H(8, .95, "kb", 8)],
    "B": [H(0, 1, "kb", 6), H(3, .6, "k"), H(6, .85, "kb", 2), H(8, .95, "kb", 3), H(11, .8, "kb", 5)],
    "C": [H(0, 1, "kb", 4), H(4, .75, "k"), H(8, .95, "kb", 4), H(12, .85, "k")],
    "F": [H(0, 1, "kb", 8), H(8, .8, "kb", 4)],
    "D": [H(0, 1, "kb", 4), H(4, .7, "k"), H(6, .85, "kb", 2), H(8, .95, "kb", 4), H(10, .7, "k"), H(12, .8, "k"), H(14, .8, "kb", 2)],
}
SEQ_ROCK = {
    "chorus1": ["A", "A", "B", "A", "A", "A", "B", "F"],
    "chorus2": ["B", "B", "A", "B", "B", "B", "D", "F"],
    "chorus3": ["D", "B", "D", "B", "D", "B", "D", "F"],
}
RLVL = {"chorus1": .9, "chorus2": 1.0, "chorus3": 1.12}
CRASH_BARS = {"chorus1": (2, 4, 6), "chorus2": (1, 2, 4, 5, 6), "chorus3": (1, 2, 3, 4, 5, 6)}


def tom_fill(ev, t0, rng, mode="mid", lvl=1.0):
    toms = (196, 165, 131, 98)
    if mode == "big":
        seq = [(s, min(3, i // 2)) for i, s in enumerate(range(8, 16))]
    elif mode == "mid":
        seq = [(10, 0), (11, 0), (12, 1), (13, 1), (14, 2), (15, 3)]
    else:
        seq = [(14, 1), (14.5, 2), (15, 2), (15.5, 3)]
    for i, (s, ti) in enumerate(seq):
        v = (.7 + .25 * i / len(seq)) * lvl
        ev.d.append((t0 + s * S16 + jit(rng, 2.5, 3), "tom", v, .38 + .08 * ti, dict(f0=toms[ti])))
        if mode == "big" and i % 2 == 0:
            ev.d.append((t0 + s * S16 + jit(rng, 2.5, 3), "snare_r", .35 * lvl, .5, {}))


def gen_rock(ev, b, tl, rng):
    sec, k, n, t0 = b["section"], b["k"], b["n"], b["t0"]
    lv = RLVL[sec]
    name = SEQ_ROCK[sec][k]
    last = k == n - 1
    pat = RP[name]
    cut = 8 if (last and sec != "chorus3") else 16
    if last and sec == "chorus3":
        cut = 12
    emit_pattern(ev, b, tl, rng, pat, "kick_r", "rock", vs=lv, sig=5.0, cut=cut, gain808=b["arr"]["bass808"])
    clap_v = {"chorus1": .3, "chorus2": .5, "chorus3": .65}[sec]
    for step in (4, 12):
        if last and step == 12:
            continue
        snare_clap(ev, t0, step, (.95 + .05 * rng.random()) * lv, rng, clap_v, inst="snare_r", bias=6, sig=5.0)
    gh = {"chorus1": .3, "chorus2": .6, "chorus3": .7}[sec]
    if not last and rng.random() < gh:
        ev.d.append((t0 + 15 * S16 + jit(rng, 3, 4), "snare_r", .22, .5, {}))
    if sec == "chorus3" and not last and rng.random() < .5:
        ev.d.append((t0 + 7 * S16 + jit(rng, 3, 4), "snare_r", .24, .5, {}))
    drift = rng.normal(0, .003)
    small = k in (1, 5) and sec != "chorus1"
    fill_from = 8 if last else 10 if k == 3 else 14 if small else 99
    for s in range(0, 16, 2):
        if s >= fill_from:
            continue
        off = s % 4 == 2
        if sec == "chorus1":
            kind = "o" if (off and s == 14 and k % 2 == 1) else "c"
            v = (.95 if s % 8 == 0 else .75 if s % 4 == 0 else .55) * .95
            hat_ev(ev, t0, s, v, rng, kind, drift=drift, sig=6.0, tau=100 if kind == "o" else None, length=300, sw=False)
        elif sec == "chorus2":
            kind = "h" if off else "c"
            v = (.95 if s % 8 == 0 else .8 if s % 4 == 0 else .65)
            hat_ev(ev, t0, s, v, rng, kind, drift=drift, sig=6.0, tau=55, sw=False)
            if k >= 4 and s + 1 < fill_from and rng.random() < .5:
                hat_ev(ev, t0, s + 1, .26 + .08 * rng.random(), rng, "c", drift=drift, sig=4, tau=10, sw=False)
        else:
            kind = "h" if off else "c"
            v = (1.0 if s % 8 == 0 else .85 if s % 4 == 0 else .7)
            hat_ev(ev, t0, s, v, rng, kind, drift=drift, sig=6.0, tau=75 if off else None, length=260, sw=False)
            if k >= 2 and s + 1 < fill_from:
                hat_ev(ev, t0, s + 1, .3 + .08 * rng.random(), rng, "c", drift=drift, sig=4, tau=10, sw=False)
    if sec != "chorus1" and not last:
        for s in range(0, 16, 2):
            ev.d.append((t0 + (s + 1) * S16 + jit(rng, 4, 5), "shaker", (.5 if sec == "chorus3" else .36) * (1 + rng.normal(0, .15)), .65 if s % 4 else .35, {}))
    # crashes of the kit (the section's first crash is the fx stem's)
    if k in CRASH_BARS[sec]:
        ev.d.append((t0 + jit(rng, 3), "crash", (.7 if k == 4 else .55) * lv, [.35, .62][k % 2], dict(rr=1 + (k % 3))))
    if sec == "chorus3" and k in (3, 7) and not last:
        ev.d.append((t0 + 8 * S16 + jit(rng, 3), "crash", .45, .55, dict(rr=2)))
    if sec == "chorus3" and k in (0, 4):
        ev.d.append((t0 + jit(rng, 2, 1), "tom", .9, .62, dict(f0=98)))
    if sec == "chorus2" and k in (0, 4):
        ev.d.append((t0 + jit(rng, 2, 1), "tom", .8, .62, dict(f0=98)))
    # fills every two bars, bigger at the 4-bar mark and the section end
    if k == 1 or k == 5:
        if sec == "chorus1":
            for s, v in ((14.5, .4), (15, .6)):
                ev.d.append((t0 + s * S16 + jit(rng, 2.5, 4), "snare_r", v, .5, {}))
        else:
            tom_fill(ev, t0, rng, mode="small", lvl=.85)
    if k == 3:
        tom_fill(ev, t0, rng, mode="mid", lvl={"chorus1": .85, "chorus2": .95, "chorus3": 1.05}[sec])
    if last:
        if sec == "chorus1":
            snare_clap(ev, t0, 8, .8, rng, 0, inst="snare_r", bias=5)
            tom_fill(ev, t0, rng, mode="mid", lvl=1.0)
            ev.d.append((t0 + 12 * S16 + jit(rng, 2, 4), "snare_r", .9, .5, {}))
        elif sec == "chorus2":
            tom_fill(ev, t0, rng, mode="big", lvl=1.05)
            ev.d.append((t0 + 12 * S16 + jit(rng, 2, 4), "snare_r", .85, .5, {}))
        else:
            tom_fill(ev, t0, rng, mode="big", lvl=1.15)
            for i, s in enumerate((12, 12.5, 13, 13.5, 14, 14.5, 15)):
                ev.d.append((t0 + s * S16 + jit(rng, 1.5, 4), "snare_r", .55 + .06 * i, .5, {}))


def gen_drop(ev, b, tl, rng):
    sec, k, t0 = b["section"], b["k"], b["t0"]
    big = sec == "post2"
    g = b["arr"]["bass808"]
    if k == 0:
        pat = [H(0, 1.0, "kb", 8), H(8, .7, "b", 7, 12, 1)]
        if big:
            pat = pat + [H(12, .9, "k")]
        emit_pattern(ev, b, tl, rng, pat, "kick_r", "drop", sig=1.5, gain808=g)
        ev.d.append((t0 + jit(rng, 2), "crash", .85 if big else .7, .38, dict(rr=3)))
        ev.d.append((t0 + jit(rng, 2), "tom", .9, .5, dict(f0=98)))
        if big:
            ev.d.append((t0 + 10 * S16 + jit(rng, 2), "kick_r", .7, .5, {}))
    else:
        pat = [H(0, 1.0, "kb", 5), H(6, .85, "kb", 3), H(10, .75 if not big else .9, "kb", 2)]
        emit_pattern(ev, b, tl, rng, pat, "kick_t", "drop", sig=1.5, cut=12, gain808=g)
        hv = .85
        roll_hats(ev, t0, 12, "tri6", rng, "up", vmax=.8 * hv, vmin=.3 * hv, pitch_rise=True)
        for i, (s, v) in enumerate(((14.5, .3), (15, .5), (15.5, .75))):
            ev.d.append((t0 + s * S16 + jit(rng, 1.5, 4), "snare_t", v, .5, dict(pitch=.2 * i)))


def gen_half(ev, b, tl, rng, last_in_half):
    t0, k = b["t0"], b["k"]
    g = b["arr"]["bass808"]
    pat = [H(0, 1.0, "kb", 8), H(10, .8, "kb", 5)] if k % 2 == 0 else [H(0, 1.0, "kb", 7), H(11, .75, "kb", 5)]
    emit_pattern(ev, b, tl, rng, pat, "kick_t", "half", vs=.95, sig=2.2, cut=12 if last_in_half else 16, tie=(k == 1 or k == 3) and not last_in_half, gain808=g)
    if last_in_half:
        pass
    snare_clap(ev, t0, 8, 1.0, rng, .65, bias=7)
    drift = rng.normal(0, .002)
    for s in range(0, 16, 2):
        if last_in_half and s >= 12:
            continue
        v = (.6 if s % 4 == 0 else .38)
        hat_ev(ev, t0, s, v, rng, "c", drift=drift, tau=14)
    if k % 2 == 1:
        hat_ev(ev, t0, 14, .45, rng, "o", tau=120, length=360)
    if rng.random() < .6:
        ev.d.append((t0 + 6 * S16 + jit(rng, 4), "rim", .3, .6, {}))
    for s in range(0, 16, 4):
        ev.d.append((t0 + (s + 2) * S16 + jit(rng, 4, 3), "shaker", .26 * (1 + rng.normal(0, .15)), .35 + .3 * ((s // 4) % 2), {}))
    if last_in_half:
        for s, v in ((12, .35), (13, .45), (14, .55), (15, .75)):
            ev.d.append((t0 + s * S16 + jit(rng, 2, 4), "snare_t", v, .5, dict(pitch=.05 * (s - 12))))
        ev.d.append((t0 + 14.5 * S16 + jit(rng, 2, 3), "kick_t", .7, .5, {}))


def gen_fade(ev, b, tl, rng):
    k, t0 = b["k"], b["t0"]
    gn = (.8, .6, .4, .0)[k]
    g = b["arr"]["bass808"]
    if k < 3:
        pat = [H(0, gn, "kb", 16 if k < 3 else 8)]
        if k == 0:
            pat.append(H(10, .55, "k"))
        emit_pattern(ev, b, tl, rng, pat, "kick_t", "fade", sig=2.0, gain808=g, tie=False)
    if k == 0:
        snare_clap(ev, t0, 12, .45, rng, .3)
    if k in (0, 1):
        ev.d.append((t0 + 4 * S16 + jit(rng, 4), "rim", .25 * (1 - k * .4), .6, {}))
    if k < 3:
        drift = rng.normal(0, .002)
        for s in range(0, 16, 4 if k else 2):
            hat_ev(ev, t0, s, (.5 - .12 * k) * (.7 if s % 8 else 1), rng, "c", drift=drift, tau=14)
    if k == 0:
        ev.d.append((t0 + jit(rng, 2), "crash", .55, .45, dict(rr=3)))


def gen_sparse(ev, b, tl, rng):
    t0 = b["t0"]
    emit_pattern(ev, b, tl, rng, [H(0, .9, "kb", 8), H(10, .7, "kb", 5)], "kick_t", "half", gain808=b["arr"]["bass808"])
    ev.d.append((t0 + 12 * S16 + jit(rng, 4), "rim", .4, .6, {}))
    for s in (0, 8):
        hat_ev(ev, t0, s, .4, rng, "c")


def gen_drums(ev, tl, only):
    for b in tl:
        if only and b["section"] not in only:
            continue
        rng = np.random.default_rng([SEED, b["bar"]])
        ev.swing = False
        tag, sec = b["arr"]["drums"], b["section"]
        if sec == "bridge":
            if b["k"] < 4:
                gen_half(ev, b, tl, rng, b["k"] == 3)
            else:
                gen_build(ev, b, tl, rng, b["k"] - 4, .95, bridge=True, prof="build")
        elif tag in ("trap", "trap_hard"):
            gen_trap(ev, b, tl, rng)
        elif tag == "build":
            gen_build(ev, b, tl, rng, b["k"], .8 if sec == "pre1" else 1.0)
        elif tag == "rock":
            gen_rock(ev, b, tl, rng)
        elif tag == "drop":
            gen_drop(ev, b, tl, rng)
        elif tag == "halftime":
            gen_half(ev, b, tl, rng, b["k"] == b["n"] - 1)
        elif tag == "fade":
            gen_fade(ev, b, tl, rng)
        elif tag == "sparse":
            gen_sparse(ev, b, tl, rng)


# ===================================================================== fx events
def typing_burst(ev, t, nkeys, rng, v0, pan0=.5, kinds=None):
    tt = t
    for i in range(nkeys):
        kind = "space" if (kinds is None and rng.random() < .12) else "key"
        v = v0 * (.6 + .4 * rng.random())
        ev.f.append((tt, "key", dict(kind=kind, rr=int(rng.integers(0, 6))), v, float(np.clip(pan0 + rng.normal(0, .06), .1, .9))))
        tt += float(np.clip(rng.lognormal(np.log(.085), .35), .04, .3))
        if rng.random() < .07:
            tt += rng.uniform(.15, .3)
    return tt


def gen_fx(ev, secs, tl, only):
    for s in secs:
        if only and s["name"] not in only:
            continue
        tags = [x for x in s["arr"]["fx"].split(",") if x]
        t0, t1, nb = s["t0"], s["t1"], s["bars"]
        rng = np.random.default_rng([SEED + 1, s["bar0"]])
        shift = s["shift"]
        if "ticks" in tags:
            outro = s["kind"] == "outro"
            for bi in range(nb):
                bt = t0 + bi * BAR
                for beat in (0, 2):
                    ev.f.append((bt + beat * BEAT + jit(rng, 0.5), "blink", {}, .22 * (1 - .25 * bi / nb if outro else 1), .5))
                if not outro:
                    # keys in the gaps of the spoken lines: end of the bar / start of the next
                    if bi in (0, 1, 2):
                        typing_burst(ev, bt + 1.82 + rng.uniform(0, .12), int(rng.integers(4, 9)), rng, .26 + .03 * bi, .3 + .4 * rng.random())
                    if bi == 3:
                        typing_burst(ev, bt + 1.75, int(rng.integers(5, 10)), rng, .3, .5)
                else:
                    if bi in (0, 1, 2):
                        typing_burst(ev, bt + 1.9 + rng.uniform(0, .1), int(rng.integers(3, 7)), rng, .2, .3 + .4 * rng.random())
            if s["kind"] == "outro":
                # the next prompt gets typed under the last line, the Enter key lands just after the music
                tt = typing_burst(ev, t1 - 1.05, 11, rng, .3, .5)
                ev.f.append((t1 + .55, "key", dict(kind="enter", rr=1), .55, .5))
                ev.f.append((t1 + 1.3, "blink", {}, .2, .5))
                ev.f.append((t1 + 2.55, "blink", {}, .14, .5))
                ev.f.append((t1 + 3.8, "blink", {}, .08, .5))
        if "riser" in tags:
            ev.f.append((t0, "riser", dict(dur=t1 - t0 - .012, level=.62 if s["name"] == "pre1" else .74, seed=s["bar0"]), 1.0, .5))
        if "riser_last" in tags:
            ev.f.append((t1 - BAR, "riser", dict(dur=BAR - .012, level=.5 if s["kind"] == "intro" else .6, seed=s["bar0"] + 5), 1.0, .5))
        if "reverse_last" in tags:
            ev.f.append((t1 - 2.1 - .012, "revcrash", dict(dur=2.1, level=.55, rr=s["bar0"] % 3), 1.0, .5))
        if "impact" in tags:
            lvl = {"chorus1": .85, "chorus2": 1.0, "chorus3": 1.15, "post1": .6, "post2": .8}.get(s["name"], .8)
            rt = S.root_midi(tl[s["bar0"]]["chord"], tl[s["bar0"]]["shift"], lo=29)
            ev.f.append((t0, "impact", dict(level=lvl, hz=float(mtof(rt)), seed=s["bar0"]), 1.0, .5))
        if "crash" in tags:
            ev.f.append((t0, "crash", dict(rr=0 if s["name"] != "chorus3" else 1), {"chorus1": .42, "chorus2": .5, "chorus3": .6}.get(s["name"], .45), .5))
        if "fadeout" in tags:
            ev.f.append((t1 + .05, "tapestop", dict(level=.3, midi=57), 1.0, .5))
        if s["kind"] == "verse" and s["name"] in ("verse1", "verse3"):
            ev.f.append((t0 + .004, "downsweep", dict(dur=1.1, level=.34, seed=s["bar0"]), 1.0, .5))
        if s["name"] in ("post1", "post2"):
            ev.f.append((t1 - 0.45 - .012, "revcrash", dict(dur=.45, level=.28, rr=1), 1.0, .5))


# ===================================================================== rendering
def segments_808(notes):
    notes = sorted(notes, key=lambda n: n["t"])
    segs = []
    for nt in notes:
        end = nt["t"] + nt["len"]
        if nt["slide"] and segs and nt["t"] - segs[-1]["end"] < BAR and nt["t"] >= segs[-1]["t"]:
            sg = segs[-1]
            sg["slides"].append((nt["t"] - sg["t"], nt["midi"], nt["glide"]))
            sg["end"] = end
            sg["hits"].append(nt)
            continue
        if segs and segs[-1]["end"] > nt["t"]:
            segs[-1]["end"] = nt["t"]
        segs.append(dict(t=nt["t"], midi=nt["midi"], end=end, vel=nt["vel"], h=nt["h"], drive=nt["drive"], tau=nt["tau"], rel=nt["rel"],
                         slides=[], hits=[nt]))
    return segs


def render_bass808(notes):
    out = np.zeros((NS, 2), np.float32)
    segs = segments_808(notes)
    for sg in segs:
        dur = max(.05, sg["end"] - sg["t"])
        y = render_808(sg["midi"], dur, min(sg["vel"], 1.1), sg["slides"], sg["h"], sg["drive"], sg["tau"], sg["rel"])
        y = np.tanh(1.25 * y) / 1.25
        put(out, y, sg["t"], 1.0, .5)
    out = hp(out, 30, 4)
    out = lp(out, 1500, 2)
    # slight tone shaping: scoop 300 Hz a little so the harmonics stay audible without mud
    out = pb(out, PeakFilter(cutoff_frequency_hz=310, gain_db=-2.5, q=.9))
    return (out * .8).astype(np.float32), segs


def kick_times(ev, segs):
    rows = []
    for (t, inst, v, pan, kw) in ev.d:
        if inst in ("kick_t", "kick_r"):
            rows.append((t, v, 1, 0, 0))
    for sg in segs:
        rows.append((sg["t"], sg["vel"], 0, 1, sg["midi"]))
    rows.sort()
    det = np.array(rows, float).reshape(-1, 5)
    merged = []
    for r in rows:
        if merged and r[0] - merged[-1][0] < .025:
            merged[-1][1] = max(merged[-1][1], r[1])
        else:
            merged.append([r[0], r[1]])
    return np.array(merged, float).reshape(-1, 2), det


GAIN = dict(kick_t=1.0, kick_r=1.0, snare_t=.85, clap=.7, snare_r=.95, hat_c=.6, hat_o=.6, rim=.5, wood=.5, conga=.5, shaker=.3,
            tom=.9, crash=.5)
BUS = dict(kick_t="kick", kick_r="rkick", snare_t="snare", clap="snare", snare_r="rock", hat_c="hats", hat_o="hats", rim="perc",
           wood="perc", conga="perc", shaker="perc", tom="rock", crash="rock")


def render_drums(ev):
    B = {k: np.zeros((NS, 2), np.float32) for k in ("kick", "rkick", "snare", "hats", "perc", "rock")}
    hats = sorted([e for e in ev.d if e[1] in ("hat_c", "hat_o")], key=lambda e: e[0])
    choke = {}
    for i, e in enumerate(hats):
        if e[1] == "hat_o" and i + 1 < len(hats):
            choke[id(e)] = hats[i + 1][0] - e[0]
    cnt = {}
    for e in ev.d:
        t, inst, v, pan, kw = e
        if t < 0 or t > S.TOTAL_SECONDS:
            continue
        c = cnt[inst] = cnt.get(inst, 0) + 1
        rr = c % 4
        g = GAIN[inst] * (v ** 1.25)
        if inst == "kick_t":
            x = kick_trap(v, rr, kw.get("fend", 49.0))
        elif inst == "kick_r":
            x = kick_rock(v, rr, kw.get("fend", 54.0))
        elif inst == "snare_t":
            x = snare_trap(v, rr, kw.get("pitch", 0))
        elif inst == "clap":
            x = clap(v, rr)
        elif inst == "snare_r":
            x = snare_rock(v, rr, kw.get("pitch", 0))
        elif inst in ("hat_c", "hat_o"):
            x = hat_sample(int(kw["tau"]), int(round(min(v, 1) * 8)), int(round(kw.get("pitch", 0) * 3)), c % 5, int(kw["length"])).astype(np.float64)
            if id(e) in choke:
                m = int((choke[id(e)] + .006) * SR)
                if m < len(x):
                    x = x[:m].copy()
                    fade_end(x, 6)
        elif inst == "rim":
            x = rim(v, rr)
        elif inst == "wood":
            x = perc_wood(v, rr)
        elif inst == "conga":
            x = perc_conga(v, rr)
        elif inst == "shaker":
            x = shaker(v, rr)
        elif inst == "tom":
            x = tom(kw["f0"], v, rr)
        elif inst == "crash":
            x = crash_sample(kw.get("rr", 0))
            put(B[BUS[inst]], x, t, g, 0)
            continue
        else:
            continue
        put(B[BUS[inst]], x, t, g, pan)
    return B


def process_drums(B):
    kick = hp(B["kick"], 32, 4)
    kick = pb(kick, Compressor(threshold_db=-12, ratio=3, attack_ms=6, release_ms=90))
    # trap snare: short plate-ish reverb (kept out of the low mids)
    sn = B["snare"]
    wet = pb(sn, Reverb(room_size=.26, damping=.7, wet_level=1.0, dry_level=0.0, width=1.0))
    snare = sn + .2 * lp(hp(wet, 400), 6500)
    snare = hp(snare, 110)
    snare = pb(snare, HighShelfFilter(cutoff_frequency_hz=5500, gain_db=-3.0))
    # parallel compression keeps the crack and thickens the body / tail
    snare = snare + .5 * pb(snare, Compressor(threshold_db=-24, ratio=8, attack_ms=7, release_ms=90))
    hats = hp(B["hats"], 4800, 2)
    hats = pb(hats, Reverb(room_size=.2, damping=.7, wet_level=.08, dry_level=.95, width=1.0))
    perc = pb(B["perc"], Reverb(room_size=.3, damping=.6, wet_level=.14, dry_level=.9, width=1.0))
    perc = hp(perc, 250)
    # rock kit: dry + room (compressed, convolved with a synthesized room, band limited)
    rk = hp(B["rkick"], 32, 4)
    rock_dry = B["rock"] + rk
    mono = rock_dry.mean(axis=1)
    ir = room_ir()
    room = np.stack([oaconvolve(mono, ir[:, 0])[:NS], oaconvolve(mono, ir[:, 1])[:NS]], 1).astype(np.float32)
    room = hp(lp(room, 7500), 160)
    room = pb(room, Compressor(threshold_db=-30, ratio=6, attack_ms=3, release_ms=160))
    rock_k = pb(rk, PeakFilter(cutoff_frequency_hz=330, gain_db=-3, q=1.0), Compressor(threshold_db=-10, ratio=3, attack_ms=10, release_ms=100))
    rock_b = pb(B["rock"], Compressor(threshold_db=-16, ratio=2.5, attack_ms=12, release_ms=110))
    mix = (kick * 1.0 + snare * 1.0 + hats * 1.0 + perc * 1.0 + rock_k * 2.4 + rock_b * 2.4 + room * 6.5)
    mix = pb(mix, PeakFilter(cutoff_frequency_hz=250, gain_db=-2.5, q=.8), HighShelfFilter(cutoff_frequency_hz=8000, gain_db=-2.5),
             Compressor(threshold_db=-14, ratio=2.0, attack_ms=22, release_ms=140))
    # New-York style parallel compression: slow attack so transients stay, loud tails come up
    mix = mix + .5 * pb(mix, Compressor(threshold_db=-30, ratio=10, attack_ms=14, release_ms=110))
    return (mix * DRUM_TRIM).astype(np.float32)


def render_fx(ev):
    bus = np.zeros((NS, 2), np.float32)
    tick_bus = np.zeros((NS, 2), np.float32)
    for (t, name, kw, g, pan) in ev.f:
        if name == "key":
            put(tick_bus, key_click(kw["kind"], kw["rr"]), t, g, pan)
        elif name == "blink":
            put(tick_bus, blink_tick(), t, g, pan)
        elif name == "riser":
            put(bus, fx_riser(kw["dur"], kw["level"], kw["seed"]), t, g)
        elif name == "revcrash":
            put(bus, fx_reverse_crash(kw["dur"], kw["level"], kw["rr"]), t, g)
        elif name == "impact":
            put(bus, fx_impact(kw["level"], kw["hz"], kw["seed"]), t, g)
        elif name == "crash":
            put(bus, crash_sample(kw["rr"]), t, g)
        elif name == "downsweep":
            put(bus, fx_downsweep(kw["dur"], kw["level"], kw["seed"]), t, g)
        elif name == "tapestop":
            put(bus, fx_tape_stop(kw["midi"], 1.6, kw["level"]), t, g)
    tick_bus = pb(tick_bus, Reverb(room_size=.28, damping=.6, wet_level=.2, dry_level=.9, width=1.0))
    return (bus + tick_bus * 1.0).astype(np.float32)



# ===================================================================== sfx stem (animation accents): whoosh, stinger, glitch, pixel
def saw_bl(freq, n, ph0=0.0):
    """polyBLEP saw."""
    f = np.full(n, float(freq)) if np.isscalar(freq) else np.asarray(freq, float)
    dt = f / SR
    ph = (ph0 + np.cumsum(dt)) % 1.0
    y = 2 * ph - 1
    m = ph < dt
    t = ph[m] / dt[m]
    y[m] -= 2 * t - t * t - 1
    m = ph > 1 - dt
    t = (ph[m] - 1) / dt[m]
    y[m] -= t * t + 2 * t + 1
    return y


def pulse_bl(f, duty):
    """Band-limited pulse wave (additive), f an array of frequencies."""
    ph = np.cumsum(f) / SR
    K = max(1, int(min(30, (SR / 2 - 800) / max(float(np.max(f)), 1.0))))
    y = np.zeros(len(f))
    for k in range(1, K + 1):
        y += (2 / (np.pi * k)) * np.sin(np.pi * k * duty) * np.cos(2 * np.pi * k * ph)
    return y


def blip(m0, m1=None, dur=.08, duty=.5, decay=None):
    m1 = m0 if m1 is None else m1
    n = int(dur * SR)
    t = tv(n)
    f = mtof(m0 + (m1 - m0) * np.minimum(1, t / (dur * .35)))
    y = pulse_bl(f, duty) * atk(n, .001) * np.exp(-t / (decay or dur * .45))
    return fade_end(y * .6, 5)


def sparkle(f0, dur=.16):
    n = int(dur * SR)
    t = tv(n)
    y = (np.sin(2 * np.pi * f0 * t) + .4 * np.sin(2 * np.pi * f0 * 2.76 * t)) * ex(t, .045) * atk(n, .0008)
    return fade_end(y * .5, 5)


def sfx_whoosh(dur, level, seed):
    n = int(dur * SR)
    t = np.linspace(0, 1, n)
    nz = sweep_noise(dur, 1500, 11000, .8, .03, seed, 1.5)
    nz = hp(nz, 1300) * (t ** 1.7)[:, None]
    tone = np.sin(phase(900 * 4 ** (t ** 1.4))) * (t ** 2.2 * .1)
    pan = .22 + .56 * t
    g = np.stack([np.cos(pan * np.pi / 2), np.sin(pan * np.pi / 2)], 1) * 1.4142
    y = (nz * .8 + tone[:, None]) * g
    y *= np.minimum(1, np.arange(n)[:, None] / (.03 * SR))
    fade_end(y, 25)
    return y * level


def sfx_stinger(chord, shift, level, seed=0):
    """Brass-like chord hit + low taiko-ish impact (cymbal swell is placed separately)."""
    dur = 1.25
    n = int(dur * SR)
    t = tv(n)
    r, third = S.chord_tones(chord, shift, base=53)[0], S.CHORDS[chord][1]
    notes = [r - 12, r, r + 7, r + 12, r + 12 + third, r + 19]
    y = np.zeros((n, 2))
    for i, m in enumerate(notes):
        for j, det in enumerate((-6, 6)):
            v = saw_bl(mtof(m) * 2 ** (det / 1200), n, _rng("st", seed, i, j).random())
            pan = .5 + (.22 if (i + j) % 2 else -.22) * (.4 + .6 * i / len(notes))
            y[:, 0] += v * np.cos(pan * np.pi / 2) * (.16 if i else .22)
            y[:, 1] += v * np.sin(pan * np.pi / 2) * (.16 if i else .22)
    e = (1 - np.exp(-t / .015)) * np.exp(-t / .07)
    y = lp(y, 700, 2) * (1 - e)[:, None] + lp(y, 5200, 2) * e[:, None]
    amp = atk(n, .008) * (.8 * ex(t, .085) + .2 * ex(t, .22))
    y = y * amp[:, None]
    y = pb(y, Reverb(room_size=.45, damping=.5, wet_level=.2, dry_level=.9, width=1.0))
    f = 52 + 60 * ex(t, .07)
    boom = np.sin(phase(f)) * ex(t, .22) * (1 - ex(t, .003))
    boom += lp(_rng("stb", seed).standard_normal(n), 170, 2) * ex(t, .09) * 1.2
    y = y * .75 + boom[:, None] * .55
    return fade_end(y, 60) * level


def sfx_glitch(chord_midis, level, seed, dur=BEAT):
    r = _rng("glitch", seed)
    n = int(dur * SR)
    srcn = int(.3 * SR)
    ts = tv(srcn)
    src = np.zeros(srcn)
    for m in chord_midis:
        src += pulse_bl(np.full(srcn, float(mtof(m + 24))), .25) * .3
    src *= ex(ts, .12)
    times = [0, .25, .5, .625, .75, .8125, .875, .9375, 1.0]
    out = np.zeros((n, 2))
    for i in range(len(times) - 1):
        a, b = int(times[i] * n), int(times[i + 1] * n)
        L = b - a
        off = int(r.integers(0, int(.03 * SR)))
        seg = np.pad(src[off:off + L], (0, max(0, L - len(src[off:off + L]))))
        q = 2 ** 5
        seg = np.round(seg * q) / q
        h = int(r.integers(3, 9))
        seg = np.repeat(seg[::h], h)[:L]
        seg = seg * (.45 + .55 * i / (len(times) - 2)) * np.linspace(1, .5, L)
        fade_end(seg, 2)
        pan = .25 if i % 2 == 0 else .75
        out[a:b, 0] += seg * np.cos(pan * np.pi / 2) * 1.414
        out[a:b, 1] += seg * np.sin(pan * np.pi / 2) * 1.414
    # tape-stop style dive over the last third of the beat
    m = int(.34 * n)
    tt = np.linspace(0, 1, m)
    dive = pulse_bl(2400 * (.1 ** tt), .5) * (1 - tt) ** 1.2 * .18
    out[n - m:] += dive[:, None]
    out = hp(out, 900)
    return fade_end(out, 8) * level


def pixel_arp(notes, step, vel_list, duty=.25, pan0=.3, swing=0.0):
    """Returns list of (dt, sample, gain, pan) for an arpeggio of blips."""
    out = []
    for i, (m, v) in enumerate(zip(notes, vel_list)):
        dt = i * step + (swing * step if i % 2 else 0)
        out.append((dt, blip(m, None, .09, duty, .05), v, pan0 + .4 * (i % 2)))
    return out


def gen_sfx(ev, secs, tl, only):
    for s in secs:
        if only and s["name"] not in only:
            continue
        tags = [x for x in s["arr"]["fx"].split(",") if x]
        t0, t1, nb, name = s["t0"], s["t1"], s["bars"], s["name"]
        rng = np.random.default_rng([SEED + 2, s["bar0"]])
        sh = s["shift"]
        if "whoosh" in tags:
            d = {"verse1": 1.1, "verse2": 1.0, "verse3": .95, "bridge": 1.2}.get(name, 1.0)
            ev.s.append((t0 - d, "whoosh", dict(dur=d, level=.95 if name == "verse1" else 1.15, seed=s["bar0"]), 1.0, .5))
        if "stinger" in tags:
            ev.s.append((t0 - .42, "swell", dict(dur=.42, level=.3, rr=2), 1.0, .5))
            ev.s.append((t0, "stinger", dict(chord=tl[s["bar0"]]["chord"], shift=sh, level=.75 if name != "chorus3" else .9, seed=s["bar0"]), 1.0, .5))
        if "glitch" in tags:
            lb = tl[s["bar0"] + nb - 1]
            ch = S.chord_tones(lb["chord"], lb["shift"], base=60)
            ev.s.append((t1 - BEAT, "glitch", dict(chord=ch, level=.45 if s["kind"] == "post" else .3, seed=s["bar0"]), 1.0, .5))
        if "pixel" in tags:
            if s["kind"] == "intro":
                for i, (m, v) in enumerate(zip((81, 84, 88, 93), (.35, .4, .45, .55))):
                    ev.s.append((.2 + i * .085, "blip", dict(m0=m, m1=None, dur=.09, duty=.25), v, .3 + .4 * (i % 2)))
                for bi in (1, 2):
                    bt = t0 + bi * BAR
                    ev.s.append((bt + 1.5 * BEAT, "blip", dict(m0=88, m1=93, dur=.1, duty=.5), .3, .6))
                    ev.s.append((bt + 1.5 * BEAT + .11, "blip", dict(m0=93, m1=93, dur=.12, duty=.5), .3, .4))
                bt = t0 + 3 * BAR
                run = (81, 84, 86, 88, 91, 93, 96, 100)
                for i, m in enumerate(run):
                    ev.s.append((bt + 2 * BEAT + i * S16 - .1 * 0, "blip", dict(m0=m, m1=None, dur=.09, duty=.25), .22 + .04 * i, .3 + .4 * (i % 2)))
            elif s["kind"] == "post":
                for bi in range(nb):
                    b = tl[s["bar0"] + bi]
                    tones = S.chord_tones(b["chord"], b["shift"], base=72)
                    seq = [tones[0], tones[1], tones[2], tones[0] + 12, tones[2], tones[1], tones[2], tones[0] + 12]
                    nstep = 16 if bi < nb - 1 else 12
                    for i in range(nstep):
                        m = seq[i % 8] + (12 if (i // 8) % 2 and i % 4 == 0 else 0)
                        ev.s.append((b["t0"] + i * S16, "blip", dict(m0=m, m1=None, dur=.09, duty=.25 if i % 4 else .5), (.34 if i % 4 == 0 else .22) * (1 + rng.normal(0, .08)), .3 + .4 * (i % 2)))
                    for beat in range(4 if bi < nb - 1 else 3):
                        ev.s.append((b["t0"] + beat * BEAT + 2 * S16 + rng.uniform(0, .02), "sparkle", dict(f0=float(rng.choice([3136, 3520, 4186, 4699, 5274]))), .3, float(rng.uniform(.15, .85))))
            elif s["kind"] == "outro":
                for bi in range(3):
                    bt = t0 + bi * BAR
                    ev.s.append((bt + 2 * BEAT + .02, "blip", dict(m0=93 - 2 * bi, m1=88 - 2 * bi, dur=.1, duty=.5), .26 - .05 * bi, .6))
                    if bi == 1:
                        for i in range(3):
                            ev.s.append((bt + 3 * BEAT + i * .09, "sparkle", dict(f0=3520 + 500 * i), .22, .3 + .2 * i))
                for i, m in enumerate((93, 88, 84, 81, 76)):
                    ev.s.append((t1 + 1.0 + i * .12, "blip", dict(m0=m, m1=m - 1, dur=.14, duty=.5), .36 - .04 * i, .5 + .15 * (-1) ** i))


def render_sfx(ev):
    bus = np.zeros((NS, 2), np.float32)
    for (t, name, kw, g, pan) in ev.s:
        if name == "whoosh":
            put(bus, sfx_whoosh(kw["dur"], kw["level"], kw["seed"]), t, g)
        elif name == "swell":
            put(bus, fx_reverse_crash(kw["dur"], kw["level"], kw["rr"]), t, g)
        elif name == "stinger":
            put(bus, sfx_stinger(kw["chord"], kw["shift"], kw["level"], kw["seed"]), t, g)
        elif name == "glitch":
            put(bus, sfx_glitch(kw["chord"], kw["level"], kw["seed"]), t, g)
        elif name == "blip":
            put(bus, blip(kw["m0"], kw["m1"], kw["dur"], kw["duty"], .05 if kw["dur"] < .1 else None), t, g, pan)
        elif name == "sparkle":
            put(bus, sparkle(kw["f0"]), t, g, pan)
    # a little air on the playful sounds, kept out of the low mids
    wet = pb(bus, Reverb(room_size=.35, damping=.5, wet_level=1.0, dry_level=0.0, width=1.0))
    return (bus + .22 * hp(wet, 900)).astype(np.float32)


def write_stem(path, x):
    x = np.asarray(x, np.float32)
    assert x.shape == (NS, 2), x.shape
    wavfile.write(str(path), SR, x)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="", help="comma separated section names to render (others silent) into work/only_*.wav")
    ap.add_argument("--times-only", action="store_true", help="only write work/kick_times.npy (fast) and exit")
    a = ap.parse_args()
    only = {x for x in a.only.split(",") if x}
    tl, secs = S.timeline(), S.sections()
    for o in only:
        assert o in {s["name"] for s in secs}, f"unknown section {o}"
    WORK.mkdir(parents=True, exist_ok=True)
    STEMS.mkdir(parents=True, exist_ok=True)
    ev = Events()
    gen_drums(ev, tl, only)
    gen_fx(ev, secs, tl, only)
    gen_sfx(ev, secs, tl, only)
    segs = segments_808(ev.b)
    kt, det = kick_times(ev, segs)
    kt_path = WORK / ("kick_times_only.npy" if only else "kick_times.npy")
    np.save(kt_path, kt)
    np.save(WORK / ("kick_times_detail_only.npy" if only else "kick_times_detail.npy"), det)
    print(f"events: {len(ev.d)} drum hits, {len(ev.b)} 808 notes ({len(segs)} voices), {len(ev.f)} fx; kick_times {kt.shape} -> {kt_path}", flush=True)
    if a.times_only:
        return
    bass, _ = render_bass808(ev.b)
    print("808 rendered", flush=True)
    B = render_drums(ev)
    drums = process_drums(B)
    print("drums rendered", flush=True)
    fx = render_fx(ev)
    print("fx rendered", flush=True)
    sfx = render_sfx(ev)
    print("sfx rendered", flush=True)
    out = {"drums": drums, "bass808": bass, "fx": fx, "sfx": sfx}
    for k, v in out.items():
        pk = float(np.abs(v).max())
        if pk > .9:
            out[k] = v * (.9 / pk)
        print(f"{k}: peak {pk:.3f} -> {np.abs(out[k]).max():.3f}", flush=True)
    for k, v in out.items():
        write_stem(WORK / f"only_{k}.wav" if only else STEMS / f"{k}.wav", v)
    if only:
        mix = sum(out.values())
        write_stem(WORK / "only_mix.wav", mix * (.9 / max(.9, float(np.abs(mix).max()))))
    print("done", flush=True)


if __name__ == "__main__":
    main()
