"""B1 - guitars for song 2: stems gtr_dist.wav and gtr_clean.wav.

Everything is synthesised: Karplus-Strong style string model (block-vectorised, fractional delay, loop filter, pick
position, pick noise), power chords / barre chords with strum stagger, double-tracked takes with independent timing and
tuning, 4x oversampled multi-stage tube-style amp, synthesised 4x12 cabinet IR, noise gate, room reverb. The clean
guitar goes through a compressor, a stereo chorus and a dotted-eighth ping-pong delay.

Revision 2 (100 BPM, harder): tighter heavier amps, palm-muted riffs in all verses (swung), a 2-bar signature riff
(clean teaser in the intro bars 0-1, full in post1/post2, its tail as lead fills in the chorus bars 4 and 8), open
power chords with quick slides in the choruses, clean sections evened out to follow ARR.gtr_clean, wider clean image.

    python -W ignore b1_guitars.py                      # full song -> stems/
    python -W ignore b1_guitars.py --only chorus1,verse3  # selected sections -> work/
    python -W ignore b1_guitars.py --check FILE.wav     # measurements + spectrogram of a stem
"""
import argparse
import sys
import time
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.ndimage import maximum_filter1d
from scipy.signal import butter, fftconvolve, firwin, lfilter, resample_poly, sosfilt

sys.path.insert(0, str(Path(__file__).resolve().parent))
import structure as S  # noqa: E402

SR = S.SR
N_TOTAL = S.TOTAL_SAMPLES
AUDIO = Path("/tmp/claude-0/-home-user-My-Claude-Work/5499eaa0-05e3-580c-9777-18ac2159b91f/scratchpad/song2")
STEMS = AUDIO / "stems"
WORK = AUDIO / "work"
BEAT, BAR, S8, S16 = S.BEAT, S.BAR, S.S8, S.S16

# fixed output gains (calibrated from the full render, so --only previews have the same level as the final stem)
DIST_GAIN = 0.062
CLEAN_GAIN = 2.6


# ===================================================================== small DSP helpers
def mtof(m):
    return 440.0 * 2.0 ** ((np.asarray(m, float) - 69.0) / 12.0)


def _bq(b0, b1, b2, a0, a1, a2):
    return np.array([[b0 / a0, b1 / a0, b2 / a0, 1.0, a1 / a0, a2 / a0]])


def peaking(f0, q, gain_db, fs=SR):
    A = 10 ** (gain_db / 40)
    w = 2 * np.pi * f0 / fs
    al = np.sin(w) / (2 * q)
    c = np.cos(w)
    return _bq(1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A)


def lowshelf(f0, gain_db, q=0.7071, fs=SR):
    A = 10 ** (gain_db / 40)
    w = 2 * np.pi * f0 / fs
    al = np.sin(w) / (2 * q)
    c = np.cos(w)
    sq = 2 * np.sqrt(A) * al
    return _bq(A * ((A + 1) - (A - 1) * c + sq), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - sq),
               (A + 1) + (A - 1) * c + sq, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - sq)


def highshelf(f0, gain_db, q=0.7071, fs=SR):
    A = 10 ** (gain_db / 40)
    w = 2 * np.pi * f0 / fs
    al = np.sin(w) / (2 * q)
    c = np.cos(w)
    sq = 2 * np.sqrt(A) * al
    return _bq(A * ((A + 1) + (A - 1) * c + sq), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - sq),
               (A + 1) - (A - 1) * c + sq, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - sq)


@lru_cache(maxsize=None)
def hp(fc, order=2, fs=SR):
    return butter(order, fc, "high", fs=fs, output="sos")


@lru_cache(maxsize=None)
def lp(fc, order=2, fs=SR):
    return butter(order, fc, "low", fs=fs, output="sos")


@lru_cache(maxsize=None)
def bp(lo, hi, order=2, fs=SR):
    return butter(order, [lo, hi], "band", fs=fs, output="sos")


def chain(*sos):
    return np.vstack(sos)


def put(buf, x, t):
    """Add x into buf starting at time t (seconds)."""
    i = int(round(t * SR))
    if i < 0:
        x = x[-i:]
        i = 0
    j = min(len(buf), i + len(x))
    if j > i:
        buf[i:j] += x[: j - i]


# 4x oversampling filter (kaiser, ~80 dB, cutoff 20.5 kHz at the 176.4 kHz rate)
OS = 4
_OS_FIR = firwin(8 * OS * 8 + 1, 20500.0, window=("kaiser", 7.8), fs=SR * OS)


def up4(x):
    return resample_poly(x, OS, 1, window=_OS_FIR)


def down4(x):
    return resample_poly(x, 1, OS, window=_OS_FIR)


# ===================================================================== string model
def _lagrange(d):
    h = np.ones(4)
    for k in range(4):
        for m in range(4):
            if m != k:
                h[k] *= (d - m) / (k - m)
    return h


def ks_loop(f0, n, x, g, s):
    """Karplus-Strong loop, block-vectorised: loop delay 1/f0 (fractional, 3rd-order Lagrange), loop filter
    g*[(1-s) + s z^-1].  x is the excitation (input), n the output length."""
    D = SR / f0
    L = D - s
    M = int(np.floor(L)) - 1
    d = L - M
    c = g * np.convolve(_lagrange(d), [1 - s, s])
    P = M + 6
    y = np.zeros(P + n)
    xx = np.zeros(n)
    m = min(len(x), n)
    xx[:m] = x[:m]
    for n0 in range(0, n, M):
        B = min(M, n - n0)
        acc = xx[n0:n0 + B].copy()
        base = P + n0 - M
        for j in range(5):
            acc += c[j] * y[base - j: base - j + B]
        y[P + n0:P + n0 + B] = acc
    return y[P:]


# mode: (T60 of the open string, loop damping s, pick-noise level, low thump level, excitation noise share)
MODES = {
    "open": (2.4, 0.20, 1.0, 0.0, 0.35),
    "ring": (5.5, 0.12, 1.0, 0.0, 0.35),
    "pm": (0.32, 0.42, 0.8, 1.0, 0.55),     # palm mute
    "dead": (0.05, 0.5, 0.0, 0.0, 1.0),
    "clean": (2.6, 0.10, 0.7, 0.0, 0.20),
    "cleanl": (5.0, 0.09, 0.6, 0.0, 0.20),
}


def pluck(midi, dur, vel, rng, mode="open", cents=0.0, rel=0.05, q=None, bright=1.0, hammer=False, t60=None,
          ghost_pitch=False):
    """One plucked string. Returns a mono float array (peak roughly 0.1-0.3)."""
    T60, s, pick_amt, thump, nz_share = MODES[mode]
    if t60:
        T60 = t60
    f0 = float(mtof(midi)) * 2 ** (cents / 1200)
    D = SR / f0
    g = 10 ** (-3 * D / (SR * T60))
    n_hold = int(dur * SR)
    n_rel = int(rel * SR)
    n = n_hold + n_rel + 8
    N = int(round(D))
    # pick position: fraction of the string length from the bridge
    pp = rng.uniform(0.10, 0.20)
    k = max(3, int(pp * N))
    sq = np.concatenate([np.ones(k), -np.ones(N - k) * (k / (N - k))])
    nz = rng.standard_normal(N)
    fc = min(16000.0, 1800.0 + 7500.0 * vel * bright)
    a = np.exp(-2 * np.pi * fc / SR)
    exc = lfilter([1 - a], [1, -a], sq * (1 - nz_share) + nz * nz_share)
    if hammer:
        exc = lfilter([1 - 0.7], [1, -0.7], exc)
    exc -= exc.mean()
    exc /= np.sqrt(np.mean(exc ** 2)) + 1e-9
    y = ks_loop(f0, n, exc * (0.10 * vel ** 0.8), g, s)
    # pickup position comb (bridge humbucker ~0.12-0.19, neck ~0.22-0.3 of the string length)
    qd = (q if q else rng.uniform(0.12, 0.19)) * D
    k0 = int(qd)
    fr = qd - k0
    sh = np.zeros_like(y)
    sh[k0:] = (1 - fr) * y[: len(y) - k0]
    sh[k0 + 1:] += fr * y[: len(y) - k0 - 1]
    y = y - sh
    # pick attack noise and palm-mute thump (not in the loop)
    t = np.arange(int(0.02 * SR)) / SR
    if pick_amt > 0 and not hammer:
        click = sosfilt(bp(1800, 7500), rng.standard_normal(len(t))) * np.exp(-t / 0.0028)
        y[: len(t)] += click * (0.10 * vel * pick_amt)
    if hammer:
        click = sosfilt(bp(900, 3500), rng.standard_normal(len(t))) * np.exp(-t / 0.002)
        y[: len(t)] += click * 0.03 * vel
    if thump > 0:
        th = sosfilt(bp(110, 420), rng.standard_normal(len(t))) * np.exp(-t / 0.006)
        y[: len(t)] += th * (0.5 * vel)
    if mode == "dead":
        td = np.arange(int(0.05 * SR)) / SR
        d = sosfilt(bp(250, 3500), rng.standard_normal(len(td))) * np.exp(-td / 0.012)
        y[: len(td)] = y[: len(td)] * 0.3 + d * (0.35 * vel)
    # note-off: hand / palm mutes the string
    env = np.ones(n)
    if n_rel > 0:
        r = np.arange(n - n_hold) / max(n_rel, 1)
        env[n_hold:] = np.clip(1 - r, 0, 1) ** 2
    # a very short fade-in avoids clicks from the excitation start
    return y * env


def bend(x, cents):
    """Time-varying pitch: cents is an array (len(x)), >0 raises the pitch."""
    rate = 2.0 ** (np.asarray(cents) / 1200)
    ph = np.concatenate([[0.0], np.cumsum(rate[:-1])])
    return np.interp(ph, np.arange(len(x)), x, right=0.0)


def slide_in(x, semis=2.0, dur=0.09):
    n = len(x)
    c = np.zeros(n)
    m = min(n, int(dur * SR))
    c[:m] = -semis * 100 * (1 - (np.arange(m) / m)) ** 1.6
    return bend(x, c)


# ===================================================================== amp / cabinet
def make_cab(variant=0, seed=1):
    """Synthesised 4x12 style impulse response (minimum phase from a designed magnitude curve)."""
    rng = np.random.default_rng(seed + variant)
    n = 8192
    f = np.fft.rfftfreq(n, 1 / SR)
    res = (104, 114)[variant % 2]
    pres = (2500, 2850)[variant % 2]
    pts_hz = [10, 40, 62, 80, res, 140, 210, 320, 470, 700, 1000, 1450, 1900, pres, 3500, 4600, 5800, 7200, 9500, 13000, 22050]
    pts_db = [-70, -36, -16, -5, 2.5, 0.8, -1.0, -3.2, -4.6, -2.2, 0, 1.2, 2.4, 3.4, 0.6, -3.5, -8.0, -12.5, -19, -32, -70]
    db = np.interp(np.log(np.maximum(f, 10)), np.log(pts_hz), pts_db)
    # smooth deterministic ripple (cone breakup, mic comb)
    rip = lfilter([1], [1, -0.97], rng.standard_normal(len(f)))
    rip = rip / (np.std(rip) + 1e-9) * 1.1
    db = db + rip * np.clip((f - 300) / 1200, 0, 1) * np.clip((9000 - f) / 3000, 0, 1)
    mag = 10 ** (db / 20)
    full = np.concatenate([mag, mag[-2:0:-1]])
    cep = np.fft.ifft(np.log(full)).real
    fold = np.zeros_like(cep)
    fold[0] = cep[0]
    fold[1:n // 2] = 2 * cep[1:n // 2]
    fold[n // 2] = cep[n // 2]
    h = np.fft.ifft(np.exp(np.fft.fft(fold))).real
    ir = h[:3072].copy()
    ir[2048:] *= np.linspace(1, 0, 1024) ** 2
    # two tiny reflections inside the cabinet
    ir[int(0.00042 * SR)] += 0.05 * ir[:40].max()
    ir[int(0.00115 * SR)] -= 0.04 * ir[:40].max()
    return ir / np.sqrt(np.sum(ir ** 2))


_CABS = {}


def cab(variant):
    if variant not in _CABS:
        _CABS[variant] = make_cab(variant)
    return _CABS[variant]


def noise_gate(wet, det, thr_db=-50.0, hold=0.035, rel=0.07, look=0.004):
    e = maximum_filter1d(np.abs(det), size=int(hold * SR) | 1)
    op = (e > 10 ** (thr_db / 20)).astype(float)
    k = int(look * SR)
    op = np.concatenate([op[k:], np.zeros(k)])
    a_f = np.exp(-1.0 / (0.0012 * SR))
    a_s = np.exp(-1.0 / (rel / 3 * SR))
    gf = lfilter([1 - a_f], [1, -a_f], op)
    gs = lfilter([1 - a_s], [1, -a_s], op)
    return wet * np.maximum(gf, gs)


def hiss(n, rng, level=0.0004):
    h = sosfilt(lp(6000), rng.standard_normal(n))
    return h / (h.std() + 1e-12) * level


# amp presets: pre-HP, pre-boost (f, q, dB), trim, gain stages (gain, bias, hp, lp), post EQ, cab variant, gate, out gain
PRESETS = {
    # chorus power chords: heavy, tight low end (HP before every clipper), scooped 250-500 Hz, 3 kHz bite
    "wall": dict(hp=95, boost=(720, 0.9, 5.5), trim=1.0,
                 stages=[(8.0, 0.14, 130, 7400), (3.8, 0.08, 150, 6400), (1.5, 0.0, 70, 7500)],
                 post=[("ls", 115, 3.0), ("pk", 300, -3.5, 1.0), ("pk", 450, -2.0, 1.0), ("pk", 1500, -1.5, 0.8),
                       ("pk", 3100, 3.0, 1.0), ("hs", 7000, -1.0)],
                 cab=0, gate=-52, out=0.9),
    "wall2": dict(hp=98, boost=(770, 0.9, 5.5), trim=1.0,
                  stages=[(7.4, 0.10, 130, 7200), (4.0, 0.10, 150, 6200), (1.5, 0.0, 70, 7500)],
                  post=[("ls", 120, 3.0), ("pk", 330, -3.5, 1.0), ("pk", 480, -2.0, 1.0), ("pk", 1600, -1.5, 0.8),
                        ("pk", 3400, 3.0, 1.0), ("hs", 7000, -1.0)],
                  cab=1, gate=-52, out=0.9),
    # tight palm-muted chugs: strong pre-HP, snappy
    "chug": dict(hp=125, boost=(950, 0.9, 6.5), trim=1.0,
                 stages=[(10.5, 0.12, 140, 7600), (4.0, 0.06, 160, 6600), (1.5, 0.0, 80, 7500)],
                 post=[("ls", 115, 2.5), ("pk", 300, -3.5, 1.0), ("pk", 450, -2.0, 1.0), ("pk", 2000, 1.5, 1.0),
                       ("pk", 3200, 2.5, 1.0), ("hs", 7000, -1.0)],
                 cab=0, gate=-48, out=0.85),
    "chug2": dict(hp=128, boost=(1000, 0.9, 6.5), trim=1.0,
                  stages=[(9.8, 0.10, 140, 7400), (4.2, 0.08, 160, 6400), (1.5, 0.0, 80, 7500)],
                  post=[("ls", 115, 2.5), ("pk", 320, -3.5, 1.0), ("pk", 470, -2.0, 1.0), ("pk", 2300, 1.5, 1.0),
                        ("pk", 3400, 2.5, 1.0), ("hs", 7000, -1.0)],
                  cab=1, gate=-48, out=0.85),
    # verses: heavy palm-muted riff, mids carved so the rap vocal keeps its pocket
    "verse": dict(hp=135, boost=(1050, 0.9, 5.0), trim=1.0,
                  stages=[(9.0, 0.12, 140, 6400), (3.8, 0.06, 160, 5600), (1.4, 0.0, 90, 6500)],
                  post=[("ls", 110, 2.0), ("pk", 340, -3.5, 1.0), ("pk", 900, -3.0, 0.8), ("pk", 1700, -2.0, 0.9),
                        ("pk", 3200, 1.8, 1.0), ("hs", 5000, -2.5)],
                  cab=0, gate=-48, out=0.8),
    "verse2": dict(hp=135, boost=(1100, 0.9, 5.0), trim=1.0,
                   stages=[(8.6, 0.10, 140, 6200), (4.0, 0.08, 160, 5400), (1.4, 0.0, 90, 6500)],
                   post=[("ls", 110, 2.0), ("pk", 360, -3.5, 1.0), ("pk", 1000, -3.0, 0.8), ("pk", 1800, -2.0, 0.9),
                         ("pk", 3400, 1.8, 1.0), ("hs", 5000, -2.5)],
                   cab=1, gate=-48, out=0.8),
    # open barre chords with the third: less gain, so chords stay clear
    "crunch": dict(hp=100, boost=(900, 0.9, 3.0), trim=1.0,
                   stages=[(3.8, 0.10, 120, 6400), (2.4, 0.06, 130, 5400), (1.2, 0.0, 60, 7000)],
                   post=[("ls", 110, 1.5), ("pk", 330, -2.5, 1.0), ("pk", 2600, 2.5, 1.0), ("hs", 5500, -2.0)],
                   cab=0, gate=-52, out=0.9),
    "crunch2": dict(hp=100, boost=(950, 0.9, 3.0), trim=1.0,
                    stages=[(3.5, 0.10, 120, 6200), (2.6, 0.08, 130, 5400), (1.2, 0.0, 60, 7000)],
                    post=[("ls", 110, 1.5), ("pk", 360, -2.5, 1.0), ("pk", 2900, 2.5, 1.0), ("hs", 5500, -2.0)],
                    cab=1, gate=-52, out=0.9),
    # feedback squeal and scrapes: lots of gain
    "lead": dict(hp=150, boost=(1200, 0.8, 8.0), trim=1.0,
                 stages=[(26.0, 0.18, 150, 5600), (6.0, 0.10, 150, 5000), (1.6, 0.0, 80, 7000)],
                 post=[("ls", 130, 0.0), ("pk", 1200, 2.0, 0.9), ("pk", 3000, 1.0, 1.0), ("hs", 5200, -3.0)],
                 cab=1, gate=-60, out=0.8),
    # lead-guitar fills: singing sustain, centred
    "solo": dict(hp=170, boost=(1300, 0.8, 7.0), trim=1.0,
                 stages=[(10.0, 0.16, 160, 6600), (4.2, 0.10, 160, 5600), (1.5, 0.0, 80, 7500)],
                 post=[("ls", 140, 0.0), ("pk", 400, -2.0, 1.0), ("pk", 2200, 2.0, 0.9), ("pk", 3500, 1.5, 1.0),
                       ("hs", 6500, -2.0)],
                 cab=1, gate=-56, out=0.8),
}


def amp(x, P, os_on=True, rng=None):
    """Multi-stage tube-style amp with oversampled clipping, tone stack, cabinet and gate. x: mono DI at 44.1 kHz."""
    rng = rng or np.random.default_rng(5)
    x = x + hiss(len(x), rng)
    pre = chain(hp(P["hp"], 2), peaking(*P["boost"]))
    d = sosfilt(pre, x) * P["trim"]
    det = d.copy()
    y = up4(d) if os_on else d
    fs = SR * (OS if os_on else 1)
    for gain, bias, hpf, lpf in P["stages"]:
        y = sosfilt(chain(hp(hpf, 1, fs), lp(lpf, 1, fs)), y)
        y = np.tanh(gain * y + bias) - np.tanh(bias)
    y = sosfilt(hp(35, 2, fs), y)
    y = down4(y) if os_on else y
    tone = []
    for t in P["post"]:
        if t[0] == "ls":
            tone.append(lowshelf(t[1], t[2]))
        elif t[0] == "pk":
            tone.append(peaking(t[1], t[3], t[2]))
        elif t[0] == "hs":
            tone.append(highshelf(t[1], t[2]))
    y = sosfilt(chain(*tone, lp(9500, 2), hp(60, 2)), y)
    y = fftconvolve(y, cab(P["cab"]))[: len(x)]
    y = noise_gate(y, det, P["gate"])
    return y * P["out"]


# ===================================================================== segmented processing
def active_segments(buf, gap=1.2, pad=0.15, tail=0.8, thr=1e-5):
    """Contiguous regions of buf that contain signal, merged when closer than `gap` seconds."""
    idx = np.flatnonzero(np.abs(buf) > thr)
    if len(idx) == 0:
        return []
    segs = []
    s0 = idx[0]
    prev = idx[0]
    for i in idx[1:]:
        if i - prev > gap * SR:
            segs.append((s0, prev))
            s0 = i
        prev = i
    segs.append((s0, prev))
    out = []
    for a, b in segs:
        out.append((max(0, int(a - pad * SR)), min(len(buf), int(b + tail * SR))))
    return out


def run_amp(buf, P, os_on=True, seed=0):
    out = np.zeros_like(buf)
    for k, (a, b) in enumerate(active_segments(buf)):
        out[a:b] = amp(buf[a:b], P, os_on, np.random.default_rng(seed + k))
    return out


# ===================================================================== performance helpers
class Take:
    """One recorded take: its own tuning offset, timing bias and jitter."""

    def __init__(self, seed, bias_ms=0.0, tune=0.0, jitter_ms=5.0):
        self.rng = np.random.default_rng(seed)
        self.bias = bias_ms / 1000
        self.tune = tune
        self.jitter = jitter_ms / 1000
        self.string_tune = {}

    def t(self, t):
        return t + self.bias + self.rng.normal(0, self.jitter)

    def cents(self, midi):
        # each string keeps its own tuning error through the take, plus a tiny per-note variation
        if midi % 100 not in self.string_tune:
            self.string_tune[midi % 100] = self.rng.normal(0, 3.0)
        return self.tune + self.string_tune[midi % 100] + self.rng.normal(0, 1.2)


def strum(buf, take, t, midis, dur, vel, mode="open", direction="D", stagger=0.008, rel=0.05, slide=0.0, q=None,
          hammer=False, t60=None, bright=1.0, vib=0.0):
    order = list(midis) if direction == "D" else list(reversed(midis))
    t0 = take.t(t)
    for i, m in enumerate(order):
        v = float(np.clip(vel * take.rng.uniform(0.88, 1.06), 0.05, 1.2))
        if direction == "U":
            v *= 0.88
        x = pluck(m, dur, v, take.rng, mode, take.cents(m), rel, q=q, hammer=hammer, t60=t60, bright=bright)
        if slide:
            x = slide_in(x, slide, 0.085)
        if vib:
            tt = np.arange(len(x)) / SR
            x = bend(x, vib * np.clip(tt / 0.9, 0, 1) * np.sin(2 * np.pi * 5.2 * tt + take.rng.uniform(0, 6.28)))
        put(buf, x, t0 + i * stagger * take.rng.uniform(0.8, 1.2))


def feedback_swell(midi, dur, rng, depth=22.0, rate=5.3):
    n = int(dur * SR)
    t = np.arange(n) / SR
    env = (t / dur) ** 2.4
    vib = depth * np.clip(t / (0.5 * dur), 0, 1) * np.sin(2 * np.pi * rate * t + rng.uniform(0, 6.28))
    f = mtof(midi) * 2 ** (vib / 1200)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.42 * np.sin(2 * ph + 0.7) + 0.22 * np.sin(3 * ph + 1.9) + 0.1 * np.sin(4 * ph)
    return x * env * 0.18


def scrape(dur, up, rng):
    """Pick scrape / rake: noise swept through a bank of band-pass filters with winding-rib amplitude pulses."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    cen = np.geomspace(500, 5200, 9)
    x = np.zeros(n)
    prog = t / dur if up else 1 - t / dur
    pos = np.log2(500) + prog * (np.log2(5200) - np.log2(500))
    for fc in cen:
        nz = sosfilt(bp(fc / 1.25, fc * 1.25, 2), rng.standard_normal(n))
        gate = np.exp(-((np.log2(fc) - pos) ** 2) / (2 * 0.55 ** 2))
        x += nz * gate
    rate = 55 + 70 * prog
    pulses = 0.55 + 0.45 * np.sin(2 * np.pi * np.cumsum(rate) / SR) ** 2
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 0.7
    return x * pulses * env * 0.22


# ===================================================================== distorted guitar arrangement
def power(root, n=3):
    return [root, root + 7, root + 12, root + 19][:n]


def barre(root, third):
    return [root, root + 7, root + 12, root + 12 + third, root + 19]


CH_A = [(0, 3.0, 1.00, "D"), (3, 1.0, .80, "D"), (4, 3.0, .95, "D"), (7, 1.0, .70, "U")]
CH_A2 = [(0, 3.0, 1.00, "D"), (3, 1.0, .80, "D"), (4, 4.0, .95, "D")]
CH_A3 = [(0, 2.5, 1.00, "D"), (2.5, 0.5, .65, "U"), (3, 1.0, .85, "D"), (4, 3.0, .95, "D"), (7, 1.0, .72, "U")]
CH_B = [(0, 1, 1.00, "D"), (1, 1, .70, "U"), (2, 1, .86, "D"), (3, 1, .74, "U"), (4, 1, .95, "D"), (5, 1, .70, "U"),
        (6, 1, .86, "D"), (7, 1, .80, "U")]
CH_C = [(0, 2, 1.00, "D"), (2, 1, .70, "U"), (3, 1, .86, "D"), (4, 2, .95, "D"), (6, 1, .75, "U"), (7, 1, .85, "D")]
CH_D = [(0, 1.5, 1.00, "D"), (1.5, 1.5, .85, "D"), (3, 1, .80, "D"), (4, 2, .95, "D"), (6, 1, .75, "D"), (7, 1, .85, "U")]

CH_C3 = [(0, 2, 1.00, "D"), (2, 1, .70, "U"), (3, 1, .86, "D"), (4, 2, .95, "D")]   # stops before the lead fill

CHORUS_PLAN = {
    "chorus1": [CH_A, CH_A2, CH_A3, CH_C3, CH_A, CH_A2, CH_C, "fill"],
    "chorus2": [CH_A, CH_B, CH_A3, CH_C3, CH_B, CH_B, CH_D, "fill"],
    "chorus3": [CH_A, CH_B, CH_B, CH_C3, CH_B, CH_B, CH_D, "end"],
}

# Signature riff, 2 bars (A minor pentatonic, same notes over every chord): (16th position, MIDI, length in 16ths).
# Both bars share one rhythm (call), the second bar answers one step higher.
RIFF = [
    [(0, 45, 2.5), (3, 45, 1.0), (6, 48, 2.0), (8, 50, 3.5), (12, 48, 1.0), (14, 45, 2.0)],
    [(0, 52, 2.5), (3, 52, 1.0), (6, 55, 2.0), (8, 52, 3.5), (12, 50, 1.0), (14, 48, 1.8)],
]


def sw(p, on=True):
    """Swing offset (s) of 16th position p inside the bar: the off-16th of each pair is delayed (structure.SWING)."""
    return (2 * S.SWING - 1) * S16 if (on and int(p) % 2 == 1) else 0.0


def lick_notes(shift, which):
    """Lead fill on the last beat of a bar: 4 sixteenths from the riff's pentatonic."""
    base = 69 + shift
    offs = {"a": [(12, 7), (13, 5), (14, 3), (15, 0)], "b": [(12, 0), (13, 3), (14, 5), (15, 7)]}[which]
    notes = [(p, base + o) for p, o in offs]
    if max(n for _, n in notes) > 77:
        notes = [(p, n - 12) for p, n in notes]
    return notes


def play_lick(L, t0, shift, which, take):
    for i, (p, m) in enumerate(lick_notes(shift, which)):
        last = i == 3
        x = pluck(m, (3.2 if last else 0.9) * S16, 0.95, take.rng, "open", take.cents(m), rel=(0.3 if last else 0.03),
                  bright=1.1, q=0.14)
        if i == 0:
            x = slide_in(x, 2.0, 0.06)
        if last:
            tt = np.arange(len(x)) / SR
            x = bend(x, 20 * np.clip(tt / 0.3, 0, 1) * np.sin(2 * np.pi * 5.6 * tt))
        put(L["solo"], x, take.t(t0 + p * S16))


def play_riff(L, t0, takes, bar_idx):
    """The signature riff: long notes open (wall layers), short ones palm-muted (chug layers)."""
    for ti, take in enumerate(takes):
        for (p, m, d) in RIFF[bar_idx]:
            long = d >= 2.5
            buf = L[("wall", "wall2")[ti]] if long else L[("chug", "chug2")[ti]]
            v = 1.0 if p == 0 else (0.95 if p == 8 else 0.85)
            strum(buf, take, t0 + p * S16, power(m, 3 if long else 2), d * S16 * (1.0 if long else 0.92), v,
                  "open" if long else "pm", "D", stagger=0.006, rel=(0.1 if long else 0.015),
                  slide=(2.0 if (p == 0 and bar_idx == 0) else 0.0))


def dist_bar_post(L, b, takes, prng):
    play_riff(L, b["t0"], takes, b["k"])


def dist_bar_chorus(L, b, takes, crunch_takes, crunch_on, prng, hi_takes, solo_take):
    sec, k, t0, shift = b["section"], b["k"], b["t0"], b["shift"]
    plan = CHORUS_PLAN[sec][k]
    r = S.chord_tones(b["chord"], shift, base=40)[0]
    third = S.CHORDS[b["chord"]][1]
    end = plan == "end"
    if plan == "fill":
        hits = [(0, 2.0, 1.00, "D"), (2, 1.0, .75, "D"), (3, 1.0, .85, "D")]
    elif end:
        hits = [(0, 8.0, 1.0, "D")]
    else:
        hits = plan
    n_st = 3 if sec == "chorus1" else 4
    for (p, d8, v, st) in hits:
        t = t0 + p * S8
        dur = d8 * S8 * (0.97 if d8 <= 1.0 else 1.0)
        ring = end and p == 0
        rel = 0.7 if ring else (0.07 if d8 <= 1.0 else 0.14)
        mode = "ring" if ring else "open"
        slide = 0.0
        if p == 0 and (k == 0 or (k == 4 and sec != "chorus1")):
            slide = 2.5
        elif st == "D" and p > 0 and prng.random() < 0.34:
            slide = 1.5 + prng.random()
        vib = 14.0 if ring else 0.0
        for ti, take in enumerate(takes):
            strum(L["wall" if ti == 0 else "wall2"], take, t, power(r, n_st), dur, v, mode, st, stagger=0.0075,
                  rel=rel, slide=slide, vib=vib)
        if crunch_on:
            for ti, take in enumerate(crunch_takes):
                strum(L["crunch" if ti == 0 else "crunch2"], take, t, barre(r, third), dur, v * 0.95, mode, st,
                      stagger=0.011, rel=rel, slide=slide)
        if hi_takes is not None and not end:
            for ti, take in enumerate(hi_takes):
                strum(L["hi" if ti == 0 else "hi2"], take, t, [r + 12, r + 19, r + 24], dur, v * 0.9, "open", st,
                      stagger=0.009, rel=rel, slide=slide)
    if plan == "fill":
        # beat 3: 16th chugs, beat 4: lead fill (below)
        for ti, take in enumerate(takes):
            for i in range(4):
                strum(L["wall" if ti == 0 else "wall2"], take, t0 + (8 + i) * S16, power(r, 2), S16 * 0.8,
                      0.7 + 0.08 * i, "pm", "D", stagger=0.004, rel=0.012)
    if k in (3, 7):
        play_lick(L, t0, shift, "a" if k == 3 else "b", solo_take)


def dist_bar_pre(L, b, takes, prng):
    k = b["k"]
    sec = b["section"]
    t0 = b["t0"]
    r = S.chord_tones(b["chord"], b["shift"], base=40)[0]
    busy = sec == "pre2"
    if k == 0:
        pos = [(i * 2, 1.0 if i % 4 == 0 else (0.7 if i % 2 == 0 else 0.55)) for i in range(8)]
        if busy:
            pos += [(7, 0.35, "dead"), (15, 0.35, "dead")]
    elif k == 1:
        pos = [(i * 2, 1.0 if i % 4 == 0 else (0.72 if i % 2 == 0 else 0.58)) for i in range(6)] + \
              [(12, .9), (13, .6), (14, .8), (15, .6)]
        if busy:
            pos += [(5, 0.35, "dead")]
    elif k == 2:
        acc = {0, 3, 6, 8, 10, 12, 14}
        pos = [(i, (0.95 if i in acc else 0.5) * (0.85 + 0.15 * i / 15)) for i in range(16)]
    else:  # build: 16ths crescendo, open stab on beat 4
        pos = [(i, 0.6 + 0.4 * i / 11) for i in range(12)]
    for ti, take in enumerate(takes):
        buf = L["chug" if ti == 0 else "chug2"]
        for ev in pos:
            p, v = ev[0], ev[1]
            if len(ev) > 2:
                strum(buf, take, t0 + p * S16, power(r, 3), S16 * 0.7, v, "dead", "D", stagger=0.004, rel=0.01)
                continue
            n_st = 3 if v > 0.85 else 2
            strum(buf, take, t0 + p * S16, power(r, n_st), S16 * (1.8 if v > 0.8 else 1.5), v, "pm", "D",
                  stagger=0.004, rel=0.014)
        if k == 3:
            # open stab on beat 4 that rings into the downbeat of the chorus
            strum(buf, take, t0 + 12 * S16, power(r, 3), S16 * 3.5, 1.0, "open", "D", stagger=0.007, rel=0.05)


# Palm-muted verse riffs (16th positions per bar, k % 4); gaps are the pockets for the rap vocal. Swung with SWING.
VERSE_PATS = {
    "verse1": [[0, 6], [0, 3, 10], [0, 6, 8], [0, 3, 6, 14]],
    "verse2": [[0, 3, 6, 10, 14], [0, 3, 6, 8, 11], [0, 3, 6, 10, 12, 14], [0, 3, 6, 10, 11]],
    "verse3": [[0, 2, 3, 6, 8, 10, 11, 14], [0, 3, 4, 6, 8, 11, 12, 14], [0, 1, 3, 6, 8, 9, 11, 14], [0, 3, 6, 8, 10, 11]],
}
VERSE_END = {"verse1": [0, 6, 10, 12, 14], "verse2": [0, 3, 6, 8, 10, 12, 13, 14],
             "verse3": [0, 3, 6, 8, 10, 11]}


def dist_bar_verse(L, b, takes, prng):
    sec, k, t0 = b["section"], b["k"], b["t0"]
    r = S.chord_tones(b["chord"], b["shift"], base=40)[0]
    heavy = sec == "verse3"
    pat = list(VERSE_END[sec] if k == 7 else VERSE_PATS[sec][k % 4])
    ghosts = [p for p in (2, 5, 9, 13) if p not in pat]
    prng.shuffle(ghosts)
    ghosts = ghosts[: {"verse1": 0, "verse2": 1, "verse3": 3}[sec]]
    for ti, take in enumerate(takes):
        buf = L["verse" if ti == 0 else "verse2"]
        for p in pat:
            v = 1.0 if p == 0 else (0.88 if p in (6, 11) else 0.72)
            n_st = 3 if (heavy and v > 0.85) else 2
            strum(buf, take, t0 + p * S16 + sw(p), power(r, n_st), S16 * (1.6 if heavy else 1.5), v, "pm", "D",
                  stagger=0.004, rel=0.012)
        for p in ghosts:
            strum(buf, take, t0 + p * S16 + sw(p), power(r, 2), S16 * 0.5, 0.4, "dead", "D", stagger=0.003, rel=0.01)
        if k % 4 == 3 and k != 7 and sec != "verse1":
            strum(buf, take, t0 + 12 * S16, power(r, 3), S16 * 2.6, 0.9, "open", "D", stagger=0.007, rel=0.05)


def build_dist(only=None):
    tl = S.timeline()
    names = ("wall", "wall2", "chug", "chug2", "verse", "verse2", "crunch", "crunch2", "hi", "hi2", "solo", "lead",
             "lead2")
    L = {n: np.zeros(N_TOTAL) for n in names}
    levels = {n: np.zeros(N_TOTAL) for n in names}
    takesA = [Take(11, bias_ms=2.0, tune=-2.0, jitter_ms=5.5), Take(22, bias_ms=-1.0, tune=+2.5, jitter_ms=5.5)]
    takesC = [Take(33, bias_ms=3.0, tune=-3.0, jitter_ms=6.5), Take(44, bias_ms=0.0, tune=+3.0, jitter_ms=6.5)]
    takesH = [Take(133, bias_ms=2.0, tune=-2.5, jitter_ms=6.0), Take(144, bias_ms=-1.0, tune=+2.0, jitter_ms=6.0)]
    takesP = [Take(55, bias_ms=1.0, tune=-2.0, jitter_ms=3.5), Take(66, bias_ms=-1.0, tune=+2.0, jitter_ms=3.5)]
    takesV = [Take(77, bias_ms=1.0, tune=-2.0, jitter_ms=3.5), Take(88, bias_ms=-1.0, tune=+2.0, jitter_ms=3.5)]
    takesR = [Take(201, bias_ms=1.0, tune=-2.0, jitter_ms=3.0), Take(202, bias_ms=-1.0, tune=+2.0, jitter_ms=3.0)]
    solo_take = Take(155, bias_ms=0.0, tune=0.0, jitter_ms=2.5)
    leadT = [np.random.default_rng(91), np.random.default_rng(92)]
    for b in tl:
        sec = b["section"]
        if only and sec not in only:
            continue
        lv = b["arr"]["gtr_dist"]
        if b["kind"] == "post":
            lv = 1.0          # Revision 2: the signature riff plays full in the post sections
        if lv <= 0:
            continue
        prng = np.random.default_rng(1000 + b["bar"])
        i0, i1 = int(round(b["t0"] * SR)), int(round((b["t0"] + BAR) * SR))
        if b["kind"] == "chorus":
            crunch_on = sec in ("chorus2", "chorus3") or (sec == "chorus1" and b["k"] >= 4)
            hi_on = sec == "chorus3" or (sec == "chorus2" and b["k"] >= 4)
            dist_bar_chorus(L, b, takesA, takesC, crunch_on, prng, takesH if hi_on else None, solo_take)
            trim = {"chorus1": 1.0, "chorus2": 1.12, "chorus3": 1.25}[sec]
            for n in ("wall", "wall2", "crunch", "crunch2", "hi", "hi2"):
                levels[n][i0:i1] = trim * (lv if n.startswith("wall") else lv * (0.9 if sec == "chorus1" else 1.0))
                if sec == "chorus3" and b["k"] == 7:       # let the last chord ring out into the outro
                    levels[n][i1:i1 + SR] = levels[n][i1 - 1] * np.linspace(1, 0, SR) ** 2
            if b["k"] in (3, 7):
                levels["solo"][i0:i1 + int(0.7 * SR)] = lv * trim
        elif b["kind"] == "pre":
            dist_bar_pre(L, b, takesP, prng)
            for n in ("chug", "chug2"):
                levels[n][i0:i1] = lv
            # feedback swell over the last two bars, rake in the last half beat
            if b["k"] == 2:
                for ti in range(2):
                    fb = feedback_swell(69, BAR * 2 - 0.02, leadT[ti], depth=20 + 6 * ti, rate=5.1 + 0.4 * ti)
                    put(L["lead" if ti == 0 else "lead2"], fb, b["t0"])
                lvl_i1 = int(round((b["t0"] + 2 * BAR) * SR))
                for n in ("lead", "lead2"):
                    levels[n][i0:lvl_i1] = lv * (1.0 if sec == "pre1" else 1.25)
            if b["k"] == 3:
                for ti in range(2):
                    put(L["lead" if ti == 0 else "lead2"], scrape(0.5 * BEAT, True, leadT[ti]), b["t0"] + 3.5 * BEAT)
        elif b["kind"] == "verse":
            dist_bar_verse(L, b, takesV, prng)
            for n in ("verse", "verse2"):
                levels[n][i0:i1] = lv * {"verse1": 1.1, "verse2": 0.8, "verse3": 0.63}[sec]
            if b["k"] == 7 and sec == "verse3":
                for ti in range(2):
                    put(L["lead" if ti == 0 else "lead2"], scrape(0.95 * BEAT, True, leadT[ti]), b["t0"] + 3.0 * BEAT)
                    levels["lead" if ti == 0 else "lead2"][i0:i1] = lv * 0.8
        elif b["kind"] == "post":
            dist_bar_post(L, b, takesR, prng)
            for n in ("wall", "wall2"):
                levels[n][i0:i1] = 1.35
            for n in ("chug", "chug2"):
                levels[n][i0:i1] = 1.3
    return L, levels


# post-amp balance per layer: (preset, side, gain L, gain R, extra gain)
ROUTE = {
    "wall": ("wall", 1.0, 0.0, 1.0), "wall2": ("wall2", 0.0, 1.0, 1.0),
    "chug": ("chug", 1.0, 0.0, 1.0), "chug2": ("chug2", 0.0, 1.0, 1.0),
    "verse": ("verse", 1.0, 0.0, 2.8), "verse2": ("verse2", 0.0, 1.0, 2.8),
    "crunch": ("crunch", 0.88, 0.25, 0.62), "crunch2": ("crunch2", 0.25, 0.88, 0.62),
    "hi": ("crunch", 0.8, 0.5, 0.42), "hi2": ("crunch2", 0.5, 0.8, 0.42),
    "solo": ("solo", 0.72, 0.72, 0.95),
    "lead": ("lead", 0.9, 0.35, 0.5), "lead2": ("lead", 0.35, 0.9, 0.5),
}


def render_dist(only=None):
    t_start = time.time()
    L, levels = build_dist(only)
    print(f"  dist DI built in {time.time() - t_start:.1f}s", flush=True)
    out = np.zeros((2, N_TOTAL))
    for name, buf in L.items():
        if not np.any(buf):
            continue
        preset, gl, gr, g = ROUTE[name]
        y = run_amp(buf, PRESETS[preset], True, seed=sum(ord(c) for c in name))
        lv = lfilter([1 - 0.995], [1, -0.995], levels[name])      # smooth the level steps between sections
        y = y * lv * g
        out[0] += y * gl
        out[1] += y * gr
        print(f"  amp {name:8s} done ({time.time() - t_start:.1f}s)", flush=True)
    return mono_lows(sosfilt(hp(30, 2), room(out), axis=1)) * DIST_GAIN


def mono_lows(x, fc=120.0):
    """Linkwitz-Riley split: everything below fc is summed to mono (hard-panned doubles keep a centred low end)."""
    lo = sosfilt(chain(lp(fc, 2), lp(fc, 2)), x.mean(0))
    hi = sosfilt(chain(hp(fc, 2), hp(fc, 2)), x, axis=1)
    return hi + lo[None, :]


def room(x, wet=0.07, size=0.16):
    from pedalboard import Pedalboard, Reverb
    pb = Pedalboard([Reverb(room_size=size, damping=0.7, wet_level=wet, dry_level=1.0, width=1.0)])
    return pb(x.astype(np.float32), SR).astype(np.float64)


# ===================================================================== clean guitar
def cvoice(name, shift):
    third = S.CHORDS[name][1]
    r = S.chord_tones(name, shift, base=45)[0]
    v = [r, r + 7, r + 12, r + 12 + third, r + 19, r + 24, r + 24 + third]
    v = [x if x <= 79 else x - 12 for x in v]
    return sorted(set(v))


def stereo_chorus(x, rate=0.55, base_ms=12.0, depth_ms=3.2, mix=0.5):
    """x: mono. Returns (2, n): two modulated delay lines, opposite LFO phase on L/R."""
    n = len(x)
    t = np.arange(n)
    idx = np.arange(n, dtype=float)
    out = np.zeros((2, n))
    for ch, ph in enumerate((0.0, np.pi)):
        d = (base_ms + depth_ms * np.sin(2 * np.pi * rate * t / SR + ph)) * SR / 1000
        d2 = (base_ms * 1.7 + depth_ms * 0.8 * np.sin(2 * np.pi * rate * 1.37 * t / SR + ph + 1.0)) * SR / 1000
        w = 0.5 * (np.interp(idx - d, idx, x, left=0) + np.interp(idx - d2, idx, x, left=0))
        out[ch] = x * (1 - mix * 0.5) + w * mix
    return out


def pingpong(x, delay_s, fb, mix, hp_f=380, lp_f=3600):
    """x: (2, n). Mono feed into the left line, ping-pongs between channels."""
    n = x.shape[1]
    D = int(round(delay_s * SR))
    m = x.sum(0) * 0.5
    nb = n // D + 6
    sos = chain(hp(hp_f, 1), lp(lp_f, 2))
    EL = np.zeros((nb, D))
    ER = np.zeros((nb, D))
    for k in range(1, nb):
        a = (k - 1) * D
        blk = m[a:a + D]
        inb = np.zeros(D)
        inb[:len(blk)] = blk
        EL[k] = inb + fb * sosfilt(sos, ER[k - 1])
        ER[k] = fb * sosfilt(sos, EL[k - 1])
    # EL[k] is the echo of block k-1 (delayed by D) and sits in block k
    return x + mix * np.stack([EL.reshape(-1)[:n], ER.reshape(-1)[:n]])


def clean_tone(x_mono):
    """Compression + a touch of tube warmth (oversampled) + EQ on a mono clean DI."""
    from pedalboard import Pedalboard, Compressor
    y = sosfilt(chain(hp(130, 2), peaking(300, 1.0, -1.5), peaking(2800, 1.0, 1.8), lp(7500, 2)), x_mono)
    u = up4(y * 3.0)
    u = np.tanh(u + 0.05) - np.tanh(0.05)
    y = down4(u) / 3.0
    y = Pedalboard([Compressor(threshold_db=-21, ratio=2.6, attack_ms=8, release_ms=100)])(
        y.astype(np.float32)[None, :], SR)[0].astype(np.float64)
    return y


CP_A = [(0, 0), (2, 2), (4, 3), (6, 4), (8, 3), (10, 2), (12, 3), (14, 2)]
CP_B = [(0, 0), (2, 2), (4, 4), (6, 3), (8, 2), (10, 3), (12, 4), (14, 5)]
CP_C = [(0, 1), (2, 3), (4, 2), (6, 4), (8, 3), (10, 5), (12, 4), (14, 3)]
CP_16 = [(i, v) for i, v in enumerate([0, 2, 3, 4, 5, 4, 3, 2, 0, 2, 3, 4, 5, 4, 3, 2])]
CP_16b = [(i, v) for i, v in enumerate([1, 3, 4, 3, 5, 3, 4, 3, 1, 3, 4, 5, 6, 5, 4, 3])]


def clean_bar(buf, b, take, prng, buf2=None, take2=None):
    sec, kind, k = b["section"], b["kind"], b["k"]
    t0 = b["t0"]
    v = cvoice(b["chord"], b["shift"])
    nv = len(v)
    swing = kind == "verse"

    def note(p, idx, d16=2.5, vel=0.7, hammer=False, slide=0.0, mode="clean", tk=take, bf=buf, rel=0.12):
        m = v[min(idx, nv - 1)]
        x = pluck(m, d16 * S16, vel * tk.rng.uniform(0.9, 1.05), tk.rng, mode, tk.cents(m), rel, q=tk.rng.uniform(0.2, 0.3),
                  hammer=hammer, bright=0.9)
        if slide:
            x = slide_in(x, slide, 0.11)
        put(bf, x, tk.t(t0 + p * S16 + sw(p, swing)))

    def chord(p, idxs, d16=8, vel=0.65, mode="clean", tk=take, bf=buf, stag=0.012, rel=0.3):
        for i, ix in enumerate(idxs):
            m = v[min(ix, nv - 1)]
            x = pluck(m, d16 * S16, vel * tk.rng.uniform(0.9, 1.05), tk.rng, mode, tk.cents(m), rel, q=tk.rng.uniform(0.2, 0.3), bright=0.9)
            put(bf, x, tk.t(t0 + p * S16 + sw(p, swing)) + i * stag)

    if kind == "intro":
        if k in (0, 1):
            # the signature riff as a clean teaser: single notes an octave up, a soft octave double in the second take
            for (p, m, d) in RIFF[k]:
                for bf, tk, off, vel in ((buf, take, 12, 0.62), (buf2, take2, 24, 0.30)):
                    if bf is None:
                        continue
                    x = pluck(m + off, d * S16 * 1.25, vel * tk.rng.uniform(0.92, 1.05), tk.rng, "cleanl",
                              tk.cents(m), 0.18, q=tk.rng.uniform(0.2, 0.3), bright=0.9)
                    put(bf, x, tk.t(t0 + p * S16))
        elif k == 2:
            for p, i in CP_B:
                note(p, i, 3.0, 0.5 + 0.1 * (p % 8 == 0), mode="cleanl")
        else:
            for p, i in CP_C:
                note(p, i, 3.0, 0.55)
            for p, i in [(13, 5), (14, 4), (15, 5)]:
                note(p, i, 1.5, 0.45, hammer=(p == 14))
    elif kind == "verse":
        busy = sec == "verse2"
        pat = [[(0, 3), (3, 4), (6, 3), (10, 4)], [(0, 3), (3, 4), (6, 5), (8, 4), (11, 3)],
               [(0, 4), (3, 3), (6, 4), (10, 5)], [(0, 3), (3, 4), (6, 5), (9, 4), (12, 3), (14, 4)]][k % 4]
        if busy:
            extra = [(2, 2), (8, 3), (14, 4)] if k % 2 == 0 else [(4, 2), (10, 3), (13, 5)]
            pat = pat + [e for e in extra if e[0] not in dict(pat)]
        for p, i in pat:
            note(p, i, 2.3, 0.55 + 0.12 * (p == 0), hammer=(prng.random() < 0.12 and p > 0),
                 slide=(2.0 if prng.random() < 0.08 else 0.0))
        if k == 7:
            for j, p in enumerate((12, 13, 14, 15)):
                note(p, 3 + j % 4, 1.5, 0.5 + 0.06 * j, hammer=(j > 0))
        elif busy and k == 3:
            for j, p in enumerate((13, 14, 15)):
                note(p, 3 + j, 1.5, 0.5 + 0.06 * j, hammer=(j > 0))
    elif kind == "pre":
        pat = CP_A if k == 0 else (CP_B if k == 1 else (CP_C if k == 2 else CP_16))
        for p, i in pat:
            if k == 3 and p < 8 and p % 2 == 1:
                continue
            note(p, i, 2.6, 0.5 + 0.05 * k + 0.08 * (p % 4 == 0))
    elif kind == "chorus":
        big = sec != "chorus1"
        # chiming sustained dyads / triads with the delay on top
        chord(0, [3, 4, 5], 8, 0.5, mode="cleanl")
        chord(8, [2, 4] if k % 2 else [3, 5], 6, 0.42, mode="cleanl")
        if big and buf2 is not None:
            for p, i in (CP_C if k % 2 == 0 else CP_B):
                note(p, i + 1, 2.0, 0.34, tk=take2, bf=buf2)
    elif kind == "post":
        pass
    elif kind == "bridge":
        if k < 4:
            pat = CP_B if k % 2 == 0 else CP_A
            for p, i in pat:
                note(p, i, 3.0, 0.55 + 0.08 * (p == 0))
            if k == 3:
                note(14, 5, 2.0, 0.55, hammer=True)
            if buf2 is not None:
                chord(0, [1, 3, 4], 16, 0.38, mode="cleanl", tk=take2, bf=buf2, stag=0.02, rel=0.5)
        else:
            pat = CP_16 if k % 2 == 0 else CP_16b
            for p, i in pat:
                note(p, i, 1.8, 0.45 + 0.1 * (p % 4 == 0))
            if buf2 is not None:
                chord(0, [2, 3, 4, 5], 8, 0.5, mode="cleanl", tk=take2, bf=buf2, stag=0.014)
                chord(8, [2, 3, 4], 8, 0.46, mode="cleanl", tk=take2, bf=buf2, stag=0.014)
            if k == 7:
                for j, p in enumerate(range(10, 16)):
                    note(p, 2 + j, 1.3, 0.5 + 0.06 * j, slide=(2.0 if j == 0 else 0.0))
    elif kind == "outro":
        if k < 3:
            for p, i in (CP_A if k % 2 == 0 else CP_C):
                note(p, i, 3.2, 0.5, mode="cleanl")
        else:
            chord(0, [0, 1, 2, 3, 4], 16, 0.55, mode="cleanl", stag=0.03, rel=2.5)
            note(8, 5, 8.0, 0.4, mode="cleanl", rel=2.0)


def mod_delay(y, base_ms, depth_ms, rate, ph):
    idx = np.arange(len(y), dtype=float)
    d = (base_ms + depth_ms * np.sin(2 * np.pi * rate * idx / SR + ph)) * SR / 1000
    return np.interp(idx - d, idx, y, left=0.0)


def widen(y, rate):
    """Decorrelated stereo image of a mono clean track: chorus plus two slowly modulated delay copies (L short, R long)."""
    ch = stereo_chorus(y, rate=rate, mix=0.6)
    return 0.55 * ch + 0.45 * np.stack([mod_delay(y, 8.0, 2.5, 0.37, 0.0), mod_delay(y, 21.0, 3.0, 0.43, np.pi)])


def clean_fx(ys, lvl):
    """Stereo image, dotted-eighth ping-pong delay and reverb for the two clean takes (mono arrays, pre-level)."""
    from pedalboard import Pedalboard, Reverb
    x = np.zeros((2, N_TOTAL))
    for y, pan, rate in ((ys[0], 0.43, 0.5), (ys[1], 0.70, 0.63)):
        if np.any(y):
            g = np.array([np.cos(pan * np.pi / 2), np.sin(pan * np.pi / 2)])[:, None] * 1.2
            x += widen(y * lvl, rate) * g
    x = pingpong(x, 0.75 * BEAT, 0.38, 0.34)
    pb = Pedalboard([Reverb(room_size=0.42, damping=0.55, wet_level=0.13, dry_level=1.0, width=1.0)])
    return pb(x.astype(np.float32), SR).astype(np.float64)


def render_clean(only=None):
    t_start = time.time()
    tl = S.timeline()
    A = np.zeros(N_TOTAL)
    B = np.zeros(N_TOTAL)
    tkA = Take(301, bias_ms=2.0, tune=-1.5, jitter_ms=6.0)
    tkB = Take(302, bias_ms=-2.0, tune=+2.0, jitter_ms=7.0)
    for b in tl:
        if only and b["section"] not in only:
            continue
        if b["arr"]["gtr_clean"] <= 0:
            continue
        prng = np.random.default_rng(2000 + b["bar"])
        use_b = (b["kind"] in ("bridge", "chorus") and b["section"] != "chorus1") or (b["kind"] == "intro" and b["k"] < 2)
        clean_bar(A, b, tkA, prng, B if use_b else None, tkB)
    print(f"  clean DI built in {time.time() - t_start:.1f}s", flush=True)
    ys = []
    for sig in (A, B):
        y = np.zeros(N_TOTAL)
        if np.any(sig):
            for a, b_ in active_segments(sig, gap=2.0, pad=0.1, tail=3.0):
                y[a:b_] = clean_tone(sig[a:b_])
        ys.append(y)
    secs = [sec for sec in S.sections() if sec["arr"]["gtr_clean"] > 0 and not (only and sec["name"] not in only)]

    def level_env(corr):
        lvl = np.zeros(N_TOTAL)
        for sec in secs:
            lvl[int(round(sec["t0"] * SR)):int(round(sec["t1"] * SR))] = sec["arr"]["gtr_clean"] * corr.get(sec["name"], 1.0)
        return lfilter([1 - 0.9985], [1, -0.9985], lvl)

    # pass 1 with the plain ARR levels, then even out the sections: the final RMS of each section follows ARR.gtr_clean
    x = clean_fx(ys, level_env({}))
    cal = {}
    for sec in secs:
        seg = x[:, int(sec["t0"] * SR):int(sec["t1"] * SR)]
        cal[sec["name"]] = 10 * np.log10(np.mean(seg ** 2) + 1e-12) - 20 * np.log10(sec["arr"]["gtr_clean"])
    ref = float(np.median(list(cal.values())))
    corr = {k: float(np.clip(10 ** ((ref - v) / 20), 0.35, 2.8)) for k, v in cal.items()}
    for k, v in corr.items():
        print(f"    clean {k:8s} level correction {20 * np.log10(v):+.1f} dB")
    x = clean_fx(ys, level_env(corr))
    print(f"  clean done ({time.time() - t_start:.1f}s)", flush=True)
    return mono_lows(sosfilt(hp(30, 2), x, axis=1)) * CLEAN_GAIN


# ===================================================================== analysis
BANDS = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
VERBOSE = False


def band_levels(x, sr=SR):
    """RMS (dB) in octave bands around BANDS for a stereo (2, n) or mono array."""
    m = x.mean(0) if x.ndim == 2 else x
    sp = np.abs(np.fft.rfft(m * np.hanning(len(m)))) ** 2
    f = np.fft.rfftfreq(len(m), 1 / sr)
    out = []
    for c in BANDS:
        sel = (f >= c / 2 ** 0.5) & (f < c * 2 ** 0.5)
        out.append(10 * np.log10(sp[sel].sum() + 1e-20))
    return np.array(out)


def check(path, sections=None, png=None):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from scipy.signal import spectrogram
    sr, x = wavfile.read(path)
    x = x.T.astype(np.float64) if x.ndim == 2 else x[None].astype(np.float64)
    print(f"{path}: {x.shape[1]} samples ({x.shape[1] / sr:.2f} s), expected {N_TOTAL}")
    print(f"peak {np.abs(x).max():.3f}  clipped samples (>=0.999): {(np.abs(x) >= 0.999).sum()}  DC {x.mean(1)}")
    tl = S.timeline()
    print("bar RMS dBFS (L/R), * = active")
    rows = []
    for b in tl:
        i0, i1 = int(b["t0"] * sr), int((b["t0"] + BAR) * sr)
        seg = x[:, i0:i1]
        r = 20 * np.log10(np.sqrt((seg ** 2).mean(1)) + 1e-9)
        rows.append((b, r))
    if VERBOSE:
        for b, r in rows:
            if sections and b["section"] not in sections:
                continue
            if r.max() > -80:
                print(f"  bar {b['bar']:3d} {b['section']:8s} k{b['k']} {b['chord']:3s}  L {r[0]:6.1f}  R {r[1]:6.1f}")
    print("per section RMS dBFS (mean over bars; min..max bar):")
    for sec in S.sections():
        rs = [r for b, r in rows if b["section"] == sec["name"]]
        m = np.array([10 * np.log10(np.mean(10 ** (r / 10)) + 1e-12) for r in rs])
        pk = np.abs(x[:, int(sec["t0"] * sr):int(sec["t1"] * sr)]).max()
        if m.max() > -80:
            print(f"  {sec['name']:8s} {10 * np.log10(np.mean(10 ** (m / 10))):6.1f}  ({m.min():6.1f}..{m.max():6.1f})  peak {pk:.2f}")
    # band balance over the active region
    act = np.abs(x).max(0) > 1e-4
    seg = x[:, act]
    if seg.shape[1] > sr:
        lv = band_levels(seg)
        rel = lv - lv[4]
        print("octave bands (dB re 1 kHz):", "  ".join(f"{c}:{r:+.1f}" for c, r in zip(BANDS, rel)))
        # 16 kHz+ share
        m = seg.mean(0)
        sp = np.abs(np.fft.rfft(m * np.hanning(len(m)))) ** 2
        f = np.fft.rfftfreq(len(m), 1 / sr)
        tot = sp.sum()
        print(f"energy above 16 kHz: {10 * np.log10(sp[f > 16000].sum() / tot + 1e-20):.1f} dB re total; "
              f"above 10 kHz {10 * np.log10(sp[f > 10000].sum() / tot + 1e-20):.1f} dB; below 35 Hz {10 * np.log10(sp[f < 35].sum() / tot + 1e-20):.1f} dB")
        # low-frequency side/mid
        m_ = seg.mean(0)
        s_ = (seg[0] - seg[1]) / 2
        print(f"stereo: side/mid RMS {20 * np.log10(np.sqrt((s_ ** 2).mean()) / (np.sqrt((m_ ** 2).mean()) + 1e-12)):.1f} dB;"
              f" L/R balance {20 * np.log10(np.sqrt((seg[0] ** 2).mean()) / (np.sqrt((seg[1] ** 2).mean()) + 1e-12)):+.1f} dB")
    if png:
        # plot only the active window
        idx = np.flatnonzero(act)
        a, b_ = (idx[0], idx[-1]) if len(idx) else (0, x.shape[1])
        m = x.mean(0)[a:b_]
        f, t, Sx = spectrogram(m, sr, nperseg=2048, noverlap=1536)
        fig, ax = plt.subplots(figsize=(14, 5))
        ax.pcolormesh(t + a / sr, f, 10 * np.log10(Sx + 1e-12), vmin=-120, vmax=-40, shading="auto")
        ax.set_ylim(0, 20000)
        ax.set_yscale("symlog", linthresh=1000)
        ax.set_xlabel("s")
        ax.set_ylabel("Hz")
        fig.tight_layout()
        fig.savefig(png, dpi=80)
        print("spectrogram ->", png)


def write_stem(path, x):
    x = np.asarray(x, dtype=np.float64)
    assert x.shape == (2, N_TOTAL), x.shape
    pk = np.abs(x).max()
    if pk > 0.9:
        print(f"  peak {pk:.3f} > 0.9, scaling down for {Path(path).name}")
        x = x * (0.9 / pk)
    wavfile.write(str(path), SR, x.T.astype(np.float32))
    print(f"  wrote {path}  peak {np.abs(x).max():.3f}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="", help="comma separated section names (output goes to work/)")
    ap.add_argument("--part", default="both", choices=["both", "dist", "clean"])
    ap.add_argument("--check", default="", help="analyse a wav file")
    ap.add_argument("--png", default="")
    ap.add_argument("--bars", action="store_true", help="with --check: print RMS of every bar")
    args = ap.parse_args()
    if args.check:
        global VERBOSE
        VERBOSE = args.bars
        check(args.check, png=args.png or None)
        return
    only = set(s for s in args.only.split(",") if s) or None
    STEMS.mkdir(parents=True, exist_ok=True)
    WORK.mkdir(parents=True, exist_ok=True)
    tag = "_" + "-".join(sorted(only)) if only else ""
    out_dir = WORK if only else STEMS
    if args.part in ("both", "dist"):
        x = render_dist(only)
        write_stem(out_dir / f"gtr_dist{tag}.wav", x)
    if args.part in ("both", "clean"):
        x = render_clean(only)
        write_stem(out_dir / f"gtr_clean{tag}.wav", x)


if __name__ == "__main__":
    main()
