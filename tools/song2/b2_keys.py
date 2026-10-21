"""B2 builder: keys (FM electric piano), pad (detuned saws) and strings (bowed-saw ensemble) for song 2.

    python b2_keys.py                       render keys.wav, pad.wav, strings.wav into stems/
    python b2_keys.py --only chorus1,verse1 render only those sections into work/ (trimmed previews)
    python b2_keys.py --parts keys,strings  restrict to some stems

Everything is synthesised with numpy / scipy (polyBLEP saws, FM) and shaped with pedalboard.  Every pitch is a chord
tone of the bar it sits in (structure.chord_pcs with the section's key shift); this is verified by check_notes().
"""
import argparse
import itertools
import sys
import time
from pathlib import Path

import numpy as np
from pedalboard import (Chorus, Compressor, HighpassFilter, HighShelfFilter, LowpassFilter, PeakFilter, Pedalboard,
                        Reverb)
from scipy.io import wavfile
from scipy.signal import butter, resample_poly, sosfilt

sys.path.insert(0, str(Path(__file__).parent))
import structure as S

SR = S.SR
DATA = Path("/tmp/claude-0/-home-user-My-Claude-Work/5499eaa0-05e3-580c-9777-18ac2159b91f/scratchpad/song2")
STEMS, WORK = DATA / "stems", DATA / "work"
N = S.TOTAL_SAMPLES
TL = S.timeline()
SECS = S.sections()
BAR, BEAT, S8, S16 = S.BAR, S.BEAT, S.S8, S.S16
TWO_PI = 2 * np.pi

# final stem gains (fixed constants found by measurement, not data-derived peak normalisation)
BASE_GAIN = dict(keys=1.35, pad=0.85, strings=0.45)

NOTELOG = []     # (stem, bar, midi) for the chord-tone check


# ================================================================== helpers
def mtof(m):
    return 440.0 * 2 ** ((np.asarray(m, float) - 69) / 12)


_sos = {}


def _sosf(kind, fc, order):
    key = (kind, round(fc), order)
    if key not in _sos:
        _sos[key] = butter(order, min(fc, SR / 2 - 200) / (SR / 2), kind, output="sos")
    return _sos[key]


def lp(x, fc, order=2):
    return sosfilt(_sosf("low", fc, order), x, axis=0)


def hp(x, fc, order=2):
    return sosfilt(_sosf("high", fc, order), x, axis=0)


def bp(x, lo, hi):
    return hp(lp(x, hi), lo)


def saw(freq, n, phase0=0.0):
    """polyBLEP sawtooth, freq scalar or per-sample array."""
    f = np.full(n, float(freq)) if np.isscalar(freq) else np.asarray(freq, float)
    dt = f / SR
    ph = (phase0 + np.cumsum(dt)) % 1.0
    y = 2 * ph - 1
    m = ph < dt
    t = ph[m] / dt[m]
    y[m] -= 2 * t - t * t - 1
    m = ph > 1 - dt
    t = (ph[m] - 1) / dt[m]
    y[m] -= t * t + 2 * t + 1
    return y


def smooth(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3 - 2 * x)


def put(bus, x, t, gain=1.0):
    i = int(round(t * SR))
    if i >= bus.shape[0] or i + len(x) <= 0:
        return
    if i < 0:
        x, i = x[-i:], 0
    m = min(len(x), bus.shape[0] - i)
    bus[i:i + m] += (x[:m] * gain).astype(np.float32)


def taper(x, ms=5):
    k = min(len(x), int(ms * SR / 1000))
    if k > 1:
        x[-k:] *= np.linspace(1, 0, k)[:, None]
    return x


def pan_gains(p):
    return np.cos(p * np.pi / 2), np.sin(p * np.pi / 2)


def log_note(stem, bar, midi):
    NOTELOG.append((stem, bar, int(midi)))


def pedal(x, fx):
    return Pedalboard(fx)(np.ascontiguousarray(x.T, dtype=np.float32), SR).T.astype(np.float32)


def voice_chord(prev, name, shift, ranges, center_w=0.06, root_bottom=0.0):
    """Voice-led chord: one chord tone per range (strictly ascending), all three pitch classes covered where
    possible, minimum movement from the previous voicing, no big gaps."""
    pcs = S.chord_pcs(name, shift)
    nv = len(ranges)
    cands = [[m for m in range(lo, hi + 1) if m % 12 in pcs] for lo, hi in ranges]
    need = max(0, 3 - nv)
    best, bc = None, 1e18
    for combo in itertools.product(*cands):
        if any(combo[i] >= combo[i + 1] for i in range(nv - 1)):
            continue
        cost = 8.0 * (len(pcs - {c % 12 for c in combo}) - need)
        if root_bottom and combo[0] % 12 != (S.CHORDS[name][0] + shift) % 12:
            cost += root_bottom
        for i in range(nv - 1):
            g = combo[i + 1] - combo[i]
            if g > 12:
                cost += 2.0 * (g - 12)
        if prev is not None and len(prev) == nv:
            cost += sum(abs(a - b) for a, b in zip(combo, prev))
        cost += center_w * sum(abs(c - (lo + hi) / 2) for c, (lo, hi) in zip(combo, ranges))
        if cost < bc:
            best, bc = combo, cost
    if best is None:                       # ranges too tight: relax the ascending rule
        best = tuple(min(c, key=lambda m: abs(m - (lo + hi) / 2)) for c, (lo, hi) in zip(cands, ranges))
    return list(best)


def ladder(pcs, lo=48, hi=96):
    return [m for m in range(lo, hi + 1) if m % 12 in pcs]


def nearest_ct(pcs, target, lo=48, hi=96, avoid=None):
    """Chord tone nearest to target; when `avoid` (the previous note) is given the same pitch is excluded and leaps
    larger than a fourth are penalised, so lines stay singable."""
    def cost(m):
        c = abs(m - target)
        if avoid is not None:
            c += 3.0 * max(0, abs(m - avoid) - 4)
        return c
    return min([m for m in ladder(pcs, lo, hi) if m != avoid], key=cost)


def run_notes(pcs, top, n, lo=59, hi=90):
    lad = ladder(pcs, lo, hi)
    ti = min(range(len(lad)), key=lambda i: abs(lad[i] - top))
    return lad[max(0, ti - (n - 1)):ti + 1]


def curve(points, default=1.0):
    """Piecewise-linear curve sampled on the song grid. points: [(t_seconds, value)] sorted."""
    if not points:
        return np.full(N, default, np.float32)
    pts = sorted(points)
    tt = np.array([p[0] for p in pts])
    vv = np.array([p[1] for p in pts])
    return np.interp(np.arange(N) / SR, tt, vv).astype(np.float32)


def level_curve(stem, shape):
    """ARR level per section (fast ramps at the borders: up before the downbeat, down as a short release) times
    the extra intra-section shape points."""
    pts, prev = [], 0.0
    for s in SECS:
        L = float(s["arr"][stem])
        t0 = s["t0"]
        if not pts:
            pts.append((0.0, L))
        elif L > prev:
            pts += [(t0 - 0.02, prev), (t0 + 0.01, L)]
        else:
            pts += [(t0 - 0.005, prev), (t0 + (0.28 if L < prev else 0.0), L)]
        prev = L
    pts.append((S.TOTAL_SECONDS, prev))
    lv = curve(pts)
    return lv * (curve(shape) if shape else 1.0)


def seg_shape(sec, v0, v1, bars=None, bar_from=0):
    """Linear ramp v0 -> v1 across `bars` bars of the section starting at bar_from; returns breakpoints."""
    bars = sec["bars"] - bar_from if bars is None else bars
    ta = sec["t0"] + bar_from * BAR
    tb = ta + bars * BAR
    return [(ta, v0), (tb - 0.03, v1)]


def active_filter(only):
    if not only:
        return lambda sec: True
    s = set(only)
    return lambda sec: sec in s


# ================================================================== KEYS: FM electric piano
def ep_note(midi, dur, vel, rng):
    f = float(mtof(midi))
    rel = 0.25
    n = int((dur + rel) * SR) + 1
    t = np.arange(n) / SR
    tau = 2.6 * (262.0 / f) ** 0.45
    body = 0.5 * np.exp(-t / (tau * 0.2)) + 0.5 * np.exp(-t / tau)
    att = np.minimum(1.0, t / 0.0022)
    gate = np.where(t > dur, np.exp(-(t - dur) / 0.055), 1.0)
    kscale = min(1.0, (330.0 / f) ** 0.6)
    idx = (0.8 + 3.3 * vel) * kscale * (0.7 * np.exp(-t / 0.2) + 0.3 * np.exp(-t / (tau * 0.5)))
    w = TWO_PI * f * t
    car = np.sin(w + idx * np.sin(w))
    w2 = TWO_PI * f * 1.0021 * t
    car2 = np.sin(w2 + 0.85 * idx * np.sin(w2))
    bf = float(np.clip((1000.0 - f) / 600.0, 0.0, 1.0))
    tine = np.sin(w + 2.0 * vel * np.exp(-t / 0.028) * np.sin(14.0 * w)) * np.exp(-t / 0.07) * 0.42 * vel * bf
    bark = 0.1 * np.sin(2 * w + 0.5 * idx * np.sin(2 * w)) * np.exp(-t / 0.35)
    y = (0.58 * car + 0.42 * car2 + tine + bark) * body * att * gate
    k = int(0.03 * SR)
    thump = rng.normal(0, 1, k) * np.exp(-np.arange(k) / (0.006 * SR))
    y[:k] += 0.1 * vel * lp(thump, 900)
    y = y * (vel ** 1.15)
    l, r = pan_gains(float(np.clip(0.5 + (midi - 66) / 90.0 + rng.normal(0, .02), 0.05, 0.95)))
    out = np.stack([y * l * 1.414, y * r * 1.414], 1)
    return taper(out)


KEYS_R = {
    "verse": [(60, 68), (64, 73), (67, 77)],
    "pre": [(57, 66), (62, 71), (66, 75), (69, 79)],
    "chorus": [(55, 64), (60, 69), (64, 73), (67, 79)],
    "bridge": [(53, 62), (58, 67), (63, 72), (67, 77)],
    "intro": [(55, 64), (60, 69), (64, 73), (67, 79)],
    "outro": [(55, 64), (60, 69), (64, 73), (67, 79)],
}

V_SPARSE = [
    [(0, 3, .72, "c"), (10, 2, .55, "c")],
    [(3, 2, .55, "c"), (10, 2, .65, "c")],
    [(0, 3, .70, "c"), (7, 2, .50, "t"), (10, 2, .60, "c")],
    [(2, 2, .50, "c"), (6, 2, .60, "c"), (10, 2, .60, "c")],
]
V_BUSY = [
    [(0, 2, .70, "c"), (3, 1, .45, "t"), (6, 2, .60, "c"), (10, 2, .65, "c"), (14, 1, .50, "t")],
    [(0, 3, .70, "c"), (5, 1, .40, "t"), (7, 2, .55, "c"), (10, 2, .65, "c"), (13, 2, .55, "c")],
    [(2, 2, .55, "c"), (6, 2, .60, "c"), (8, 1, .45, "t"), (10, 2, .65, "c"), (14, 2, .60, "c")],
    [(0, 2, .70, "c"), (4, 1, .40, "t"), (7, 2, .60, "c"), (11, 1, .50, "t"), (12, 3, .60, "c")],
]
V_MIN = [
    [(10, 2, .60, "c"), (14, 1, .45, "t")],
    [(3, 1, .45, "t"), (10, 2, .62, "c")],
    [(0, 2, .60, "c"), (11, 1, .45, "t")],
    [(6, 2, .55, "c"), (14, 2, .58, "c")],
]
FILL_S = [(0, 3, .70, "c"), (10, 2, .55, "c"), (12, 1, .52, "a0"), (13, 1, .56, "a1"), (14, 1, .60, "a2"),
          (15, 1, .66, "a3")]
FILL_L = [(0, 3, .70, "c"), (8, 1, .50, "a0"), (9, 1, .52, "a1"), (10, 1, .55, "a2"), (11, 1, .58, "a3"),
          (12, 1, .60, "a4"), (13, 1, .62, "a5"), (14, 2, .74, "c")]
ANTHEM = [(0, 3, .72, "c"), (3, 3, .60, "c"), (6, 2, .55, "c"), (8, 3, .66, "c"), (11, 3, .60, "c"), (14, 2, .56, "c")]
ANTHEM_B = [(0, 8, .66, "c+"), (8, 3, .62, "c"), (11, 3, .60, "c"), (14, 2, .52, "c")]
CHORUS_FILL = [(0, 4, .72, "c"), (6, 2, .60, "c"), (8, 1, .55, "a0"), (9, 1, .57, "a1"), (10, 1, .60, "a2"),
               (11, 1, .62, "a3"), (12, 1, .64, "a4"), (13, 1, .66, "a5"), (14, 2, .78, "c+")]


def keys_events(b):
    sec, kind, k, n = b["section"], b["kind"], b["k"], b["n"]
    if kind == "verse":
        if sec == "verse2":
            pool = V_BUSY
        elif sec == "verse3":
            pool = V_MIN
        else:
            pool = V_SPARSE
        if k == n - 1:
            return FILL_L if sec != "verse3" else [(0, 2, .6, "c"), (10, 2, .6, "c"), (14, 1, .6, "a0"),
                                                   (15, 1, .62, "a1")]
        if k == 3 and sec != "verse3":
            return FILL_S
        return pool[(k * 3 + (1 if sec == "verse2" else 0)) % len(pool)]
    if kind == "pre":
        v = .42 + .12 * k + (.06 if sec == "pre2" else 0)
        if k == 0:
            return [(s, 2, v + (.06 if s % 8 == 0 else 0), "c") for s in (0, 3, 6, 8, 11, 14)]
        if k == 1:
            return [(s, 2, v + (.05 if s % 4 == 0 else 0), "c") for s in range(0, 16, 2)] if sec == "pre2" else \
                [(s, 2, v + (.06 if s % 8 == 0 else 0), "c") for s in (0, 3, 6, 8, 10, 12, 14)]
        if k == 2:
            return [(s, 2, v + (.05 if s % 4 == 0 else 0), "c") for s in range(0, 16, 2)]
        return [(0, 2, v, "c"), (2, 2, v - .05, "c"), (4, 2, v, "c"), (6, 2, v - .05, "c")] + \
            [(8 + i, 1, v - .1 + .035 * i, f"a{i % 6}") for i in range(8)]
    if kind == "chorus":
        take = {"chorus1": 1, "chorus2": 2, "chorus3": 3}[sec]
        if k == n - 1:
            return CHORUS_FILL
        base = ANTHEM if (k % 2 == 0 or take >= 2) else ANTHEM_B
        if take == 1 and k % 4 == 3:
            base = ANTHEM_B
        ev = [(s, d, min(.9, v * (1 + .08 * (take - 1))), m if take == 1 or m != "c" else m) for s, d, v, m in base]
        if take >= 2:
            ev = [(s, d, v, "c+" if s in (0, 8) else m) for s, d, v, m in ev]
            ev.append((15, 1, .42, "t"))
        if take == 3:
            ev = [(s, d, v, "c+" if m == "c" and s in (3, 11) else m) for s, d, v, m in ev]
            ev.append((7, 1, .4, "t"))
        return ev
    if kind == "intro":
        if k == 0:
            return [(0, 10, .55, "c"), (10, 4, .40, "t")]
        if k == 1:
            return [(0, 8, .55, "c"), (8, 6, .45, "c")]
        if k == 2:
            return [(0, 6, .55, "c"), (6, 2, .42, "t"), (10, 5, .50, "c")]
        return [(0, 6, .55, "c"), (8, 1, .42, "a0"), (9, 1, .44, "a1"), (10, 1, .46, "a2"), (11, 1, .48, "a3"),
                (12, 1, .50, "a4"), (14, 2, .56, "c")]
    if kind == "bridge":
        up = k >= 4
        ev = [(0, 14, .52 + .02 * k, "c+" if up else "c")]
        if k % 2 == 1:
            ev.append((8, 5, .40 + .03 * k, "t"))
        else:
            ev.append((10, 4, .38, "t"))
        if up:
            ev.append((8, 6, .50 + .02 * k, "c"))
        if k == n - 1:
            ev = [(0, 8, .62, "c+"), (8, 2, .5, "a0"), (10, 1, .52, "a1"), (11, 1, .54, "a2"), (12, 1, .56, "a3"),
                  (13, 1, .6, "a4"), (14, 2, .7, "a5")]
        return ev
    if kind == "outro":
        if k == 0:
            return [(0, 10, .50, "c"), (10, 4, .38, "t")]
        if k == 1:
            return [(0, 8, .48, "c"), (8, 6, .4, "t")]
        if k == 2:
            return [(0, 10, .45, "c"), (11, 3, .36, "t")]
        return [(0, 16, .45, "c+")]
    return []


def render_keys(active):
    bus = np.zeros((N, 2), np.float32)
    prev, prev_sec = None, None
    for b in TL:
        L = b["arr"]["keys"]
        if L <= 0:
            prev = None
            continue
        if b["section"] != prev_sec:
            prev = None
        prev_sec = b["section"]
        rng = np.random.default_rng([11, b["bar"]])
        rngs = KEYS_R[b["kind"]]
        v = voice_chord(prev, b["chord"], b["shift"], rngs)
        prev = v
        if not active(b["section"]):
            continue
        for ei, (step, dstep, vel, mode) in enumerate(keys_events(b)):
            t = b["t0"] + step * S16 + float(np.clip(rng.normal(0, .005), -.012, .012)) + \
                (0.006 if step % 4 else 0.0)
            if mode in ("c", "c+"):
                notes = list(v)
                if mode == "c+" and v[0] + 12 not in notes:
                    notes.append(v[0] + 12)
            elif mode == "t":
                notes = [v[-1]] if rng.random() < .5 else [v[-1], v[-2]]
            else:
                i = int(mode[1:])
                notes = [v[i % len(v)] + 12 * (i // len(v))]
            gate = .92 if dstep <= 3 else .98
            sp = rng.uniform(.004, .011) if len(notes) > 1 else 0.0
            for ni, m in enumerate(sorted(notes)):
                vi = float(np.clip(vel * rng.uniform(.9, 1.07) * (.9 + .1 * ni / max(1, len(notes) - 1)), .08, 1.0))
                note = ep_note(m, dstep * S16 * gate, vi, rng)
                put(bus, note, t + ni * sp)
                log_note("keys", b["bar"], m)
    return bus


def keys_chain(bus):
    x = bus.astype(np.float64)
    pre = 2.6
    bias = 0.12
    up = resample_poly(x * pre, 4, 1, axis=0)
    up = np.tanh(up + bias) - np.tanh(bias)
    dr = resample_poly(up, 1, 4, axis=0)[:N] / pre * 1.15
    x = 0.55 * dr + 0.45 * x
    x = hp(x, 22)
    t = np.arange(N) / SR
    ph = TWO_PI * 4.1 * t
    d = 0.2
    x[:, 0] *= 1 - d * (0.5 + 0.5 * np.sin(ph))
    x[:, 1] *= 1 - d * (0.5 + 0.5 * np.sin(ph + np.pi))
    shape = []
    for s in SECS:
        if s["kind"] == "pre":
            shape += seg_shape(s, .75, 1.1)
        elif s["kind"] == "outro":
            shape += [(s["t0"], 1.0), (s["t1"] - .5, .9), (s["t1"] + 2.5, .0)]
        else:
            shape += [(s["t0"], 1.0), (s["t1"] - .03, 1.0)]
    x *= level_curve("keys", shape)[:, None]
    return pedal(x, [HighpassFilter(150), PeakFilter(330, -2.5, 0.8), HighShelfFilter(3200, 4.0),
                     Compressor(threshold_db=-22, ratio=2.2, attack_ms=12, release_ms=140),
                     Chorus(rate_hz=0.7, depth=0.12, centre_delay_ms=7, mix=0.22),
                     Reverb(room_size=.42, damping=.6, wet_level=.16, dry_level=.9, width=1.0),
                     LowpassFilter(9500)])


# ================================================================== PAD: detuned saws
PAD_R = {
    "intro": [(55, 65), (60, 70), (64, 74), (67, 77)],
    "outro": [(55, 65), (60, 70), (64, 74), (67, 77)],
    "verse": [(60, 69), (64, 74), (67, 79)],
    "pre": [(55, 65), (60, 70), (64, 74), (67, 77), (72, 83)],
    "chorus": [(55, 65), (60, 70), (64, 74), (67, 77), (72, 83)],
    "post": [(55, 65), (60, 70), (64, 74), (67, 77)],
    "bridge": [(55, 65), (60, 70), (64, 74), (67, 77), (72, 83)],
}
PAD_W = [.7, .9, .85, .72, .55]


def pad_note(midi, dur, attack, release, rng):
    f0 = float(mtof(midi))
    n = int((dur + release) * SR) + 1
    t = np.arange(n) / SR
    env = smooth(t / attack) * (0.5 * (1 + np.cos(np.pi * np.clip((t - dur) / release, 0, 1))))
    out = np.zeros((n, 2))
    def unison(k):
        s = np.zeros(n)
        for _ in range(k):
            det = rng.uniform(5, 15) * rng.choice([-1, 1])
            mod = 2.5 * np.sin(TWO_PI * rng.uniform(.08, .3) * t + rng.uniform(0, TWO_PI))
            s += saw(f0 * 2 ** ((det + mod) / 1200), n, rng.random())
        return s

    centre = unison(2) * 0.6
    for ch in range(2):
        out[:, ch] = (unison(2) + centre) / np.sqrt(3)
    return taper(out * env[:, None])


def pad_plan():
    """Merged voice notes: (voice, midi, bar_from, bar_to_exclusive, section, first_bar_of_section)."""
    notes = []
    for sec in SECS:
        if sec["arr"]["pad"] <= 0:
            continue
        rngs = PAD_R[sec["kind"]]
        prev, vs = None, []
        for k in range(sec["bars"]):
            b = TL[sec["bar0"] + k]
            prev = voice_chord(prev, b["chord"], b["shift"], rngs, center_w=.05, root_bottom=14)
            vs.append(prev)
        for vi in range(len(rngs)):
            k0 = 0
            for k in range(1, sec["bars"] + 1):
                if k == sec["bars"] or vs[k][vi] != vs[k0][vi]:
                    notes.append((vi, vs[k0][vi], sec["bar0"] + k0, sec["bar0"] + k, sec["name"], k0 == 0))
                    k0 = k
    return notes


def render_pad(active):
    bus = np.zeros((N, 2), np.float32)
    for i, (vi, midi, b0, b1, secname, first) in enumerate(pad_plan()):
        if not active(secname):
            continue
        rng = np.random.default_rng([23, i])
        dur = (b1 - b0) * BAR + 0.05
        att = 1.0 if first else 0.55
        note = pad_note(midi, dur, att, 0.6, rng)
        put(bus, note, b0 * BAR + float(rng.normal(0, .006)), PAD_W[vi])
        for bb in range(b0, b1):
            log_note("pad", bb, midi)
    return bus


def pad_chain(bus):
    x = bus.astype(np.float64)
    t = np.arange(N) / SR
    # slow filter movement: brightness curve per section + LFO + swell
    BRT = dict(intro=(.30, .50), verse=(.20, .30), pre=(.30, .80), chorus=(.62, .72), post=(.50, .50),
               bridge=(.35, .78), outro=(.45, .12))
    pts, shape = [], []
    cidx = 0
    for s in SECS:
        b0, b1 = BRT[s["kind"]]
        if s["kind"] == "chorus":
            b0 += .04 * cidx
            b1 += .06 * cidx
            cidx += 1
        pts += [(s["t0"], b0), (s["t1"] - BAR, b1), (s["t1"] - .03, min(1.0, b1 + .22))]
    bright = curve(pts) + 0.12 * np.sin(TWO_PI * 0.07 * t) + 0.06 * np.sin(TWO_PI * 0.173 * t + 1.3)
    bright = np.clip(bright, 0, 1)[:, None]
    a, bnd, c = lp(x, 650), lp(x, 1900), lp(x, 5200)
    w0 = np.clip(1 - 2 * bright, 0, 1)
    w2 = np.clip(2 * bright - 1, 0, 1)
    x = a * w0 + bnd * (1 - w0 - w2) + c * w2
    del a, bnd, c
    # gentle breathing pulse (quarter notes, ~1.2 dB) in pre / chorus only
    pump = np.ones(N)
    for s in SECS:
        if s["kind"] in ("pre", "chorus"):
            i0, i1 = int(s["t0"] * SR), min(N, int(s["t1"] * SR))
            ph = ((np.arange(i0, i1) / SR) % BEAT) / BEAT
            pump[i0:i1] = 1 - 0.13 * np.exp(-ph / 0.22)
    x *= pump[:, None]
    # swells and fades
    for s in SECS:
        nxt = [q for q in SECS if q["bar0"] == s["bar0"] + s["bars"]]
        sw = 2 if s["kind"] == "pre" else 1
        if nxt and nxt[0]["kind"] != "post" and s["kind"] != "outro":
            shape += [(s["t0"], 1.0), (s["t1"] - sw * BAR, 1.0), (s["t1"] - .03, 1.8)]
        elif s["kind"] == "outro":
            shape += [(s["t0"], 1.0), (s["t1"] - 2 * BAR, 1.0), (s["t1"] - .05, .25), (s["t1"] + 2.0, 0.0)]
        else:
            shape += [(s["t0"], 1.0), (s["t1"] - .03, 1.0)]
    lv = level_curve("pad", shape)
    fade_in = np.clip(t / (2.0 * BAR), 0, 1) ** 1.5
    x *= (lv * fade_in)[:, None]
    # stereo width: mid/side
    m, sd = (x[:, 0] + x[:, 1]) / 2, (x[:, 0] - x[:, 1]) / 2
    x = np.stack([m + 1.1 * sd, m - 1.1 * sd], 1)
    return pedal(x, [HighpassFilter(190), PeakFilter(330, -3.0, 0.7), PeakFilter(520, -1.5, 0.8), PeakFilter(2600, -1.5, 0.8),
                     Chorus(rate_hz=0.22, depth=0.3, centre_delay_ms=11, mix=0.3),
                     Reverb(room_size=.78, damping=.55, wet_level=.24, dry_level=.85, width=1.0),
                     Compressor(threshold_db=-24, ratio=2.0, attack_ms=40, release_ms=300), LowpassFilter(11000)])


# ================================================================== STRINGS: bowed-saw ensemble
_NOISE = None


def noise_bp():
    global _NOISE
    if _NOISE is None:
        r = np.random.default_rng(5)
        _NOISE = bp(r.normal(0, 1, (SR * 12, 2)), 1800, 7000)
    return _NOISE


def bowed(midi, dur, vel, rng, attack=.22, release=.35, vib=1.0, nv=4, spread=.8, bright=None):
    f0 = float(mtof(midi))
    n = int((dur + release) * SR) + 1
    t = np.arange(n) / SR
    a = smooth(t / attack)
    rel = 0.5 * (1 + np.cos(np.pi * np.clip((t - dur) / release, 0, 1)))
    press = 1 + 0.06 * np.sin(TWO_PI * rng.uniform(.3, .5) * t + rng.uniform(0, TWO_PI))
    env = a * rel * press
    vdelay = .12 + attack * .5
    ve = smooth((t - vdelay) / 0.5)
    mix = np.zeros((n, 2))
    for i in range(nv):
        det = rng.normal(0, 4.5)
        vr = rng.uniform(4.9, 5.9)
        vd = vib * rng.uniform(9, 16)
        jit = 2.0 * np.sin(TWO_PI * rng.uniform(.3, 1.1) * t + rng.uniform(0, TWO_PI))
        cents = det + vd * ve * np.sin(TWO_PI * vr * t + rng.uniform(0, TWO_PI)) + jit
        v = saw(f0 * 2 ** (cents / 1200), n, rng.random())
        d = int(rng.uniform(0, .02) * SR)
        if d:
            v = np.concatenate([np.zeros(d), v[:-d]])
        p = 0.5 + ((i + 0.5) / nv - 0.5) * spread
        l, r = pan_gains(p)
        mix[:, 0] += v * l
        mix[:, 1] += v * r
    mix *= 1.414 / np.sqrt(nv)
    bt = (0.3 + 0.7 * vel) if bright is None else bright
    bm = np.clip(bt * (0.35 + 0.65 * a), 0, 1)[:, None]
    dark = lp(mix, float(np.clip(f0 * 4, 900, 2600)))
    brt = lp(mix, float(np.clip(f0 * 12, 3500, 8000)))
    y = dark * (1 - bm) + brt * bm
    ns = noise_bp()
    o = int(rng.integers(0, len(ns) - n - 1)) if len(ns) > n + 2 else 0
    y += ns[o:o + n] * (env * (0.012 + 0.02 * np.exp(-t / 0.06)) * (0.4 + vel))[:, None]
    return taper(y * (env * vel ** 1.0)[:, None])


BED_R = [(48, 59), (55, 66), (62, 73), (67, 79)]       # cello, viola, violin 2, violin 1


def ev(t, d, m, vel, **kw):
    return dict(t=t, d=d, m=int(m), vel=float(vel), **kw)


def strings_plan():
    plan = []
    chorus_take = {"chorus1": 1, "chorus2": 2, "chorus3": 3}
    C1 = [81, 79, 83, 81, 84, 84, 86, 84]
    C2 = [84, 84, 86, 84, 86, 88, 86, 88]
    for sec in SECS:
        if sec["arr"]["strings"] <= 0:
            continue
        name, kind = sec["name"], sec["kind"]
        take = chorus_take.get(name, 1)
        prev, pm = None, None
        for k in range(sec["bars"]):
            b = TL[sec["bar0"] + k]
            bar, t0 = b["bar"], b["t0"]
            pcs = S.chord_pcs(b["chord"], b["shift"])
            sh = b["shift"]
            out = []

            def add(step, dsteps, m, vel, role, ov=0.0, **kw):
                out.append(ev(t0 + step * S16, dsteps * S16 + ov, m, vel, bar=bar, section=name, role=role, **kw))

            def run(start, spacing, n, top, vel, lo_ok=60):
                for i, m in enumerate(run_notes(pcs, top, n, lo_ok, 90)):
                    rv = vel + .02 * i
                    add(start + spacing * i, spacing, m, rv, "run", ov=.05, attack=.045, release=.12, nv=5, vib=.5)
                    add(start + spacing * i, spacing, m - 12, rv - .1, "run_oct", ov=.05, attack=.045, release=.12,
                        nv=4, vib=.5)

            if kind == "verse":                                  # verse2: soft high sustains, low strings join late
                rg = [BED_R[2], BED_R[3]] if k < 4 else [BED_R[1], BED_R[2], BED_R[3]]
                prev = voice_chord(prev, b["chord"], sh, rg)
                for m in prev:
                    add(0, 16, m, .36 + .015 * k, "bed", ov=.2, attack=.7, release=.5, nv=3, bright=.28)
            elif kind == "pre":
                prev = voice_chord(prev, b["chord"], sh, BED_R[:3], root_bottom=14)
                vb = .42 + .09 * k + (.05 if name == "pre2" else 0)
                for m in prev:
                    add(0, 16, m, vb, "bed", ov=.12, attack=.35, release=.4, nv=4)
                line = {0: [(0, 8, 70), (8, 8, 73)], 1: [(0, 8, 74), (8, 8, 78)],
                        2: [(0, 8, 81), (8, 4, 84), (12, 4, 88)]}
                if k < 3:
                    lv = vb + .08
                    for step, ds, tg in line[k]:
                        m = nearest_ct(pcs, tg, 60, 90, avoid=pm)
                        pm = m
                        add(step, ds, m, lv, "line", ov=.07, attack=.16 if ds >= 8 else .09, release=.2, nv=5, vib=1.1)
                        if name == "pre2" and k >= 1:
                            add(step, ds, m - 12, lv - .1, "line_lo", ov=.07, attack=.2, release=.2, nv=4)
                else:
                    if name == "pre2":
                        run(0, 2, 8, 86, vb + .1)
                    else:
                        run(4, 2, 6, 84, vb + .1)
            elif kind == "chorus":
                prev = voice_chord(prev, b["chord"], sh, BED_R, root_bottom=14)
                bv = {1: .60, 2: .72, 3: .86}[take]
                for m in prev:
                    add(0, 16, m, bv, "bed", ov=.14, attack=.28, release=.4, nv=4)
                if take == 3:                                    # extra root octave up for the biggest chorus
                    add(0, 16, prev[0] + 12, bv - .08, "bed_hi", ov=.14, attack=.3, release=.4, nv=3)
                cont = (C1 if take == 1 else C2 if take == 2 else [c + 2 for c in C2])[k]
                runs = {1: {3: (8, 2, 4), 7: (8, 1, 8)}, 2: {1: (8, 2, 4), 3: (8, 1, 8), 5: (8, 2, 4), 7: (8, 1, 8)},
                        3: {1: (8, 1, 8), 3: (4, 2, 6), 5: (8, 1, 8), 7: (0, 2, 8)}}[take].get(k)
                pats = [[(0, 8, 0), (8, 8, 2)], [(0, 12, 0), (12, 4, -2)], [(0, 6, 0), (6, 2, -3), (8, 8, 3)]]
                pat = pats[k % 3] if k % 4 != 3 else [(0, 8, 0), (8, 8, 2)]
                if runs and runs[0] == 0:
                    pat = []
                mv = bv + .12
                stop = runs[0] if runs else 99
                for step, ds, off in pat:
                    if step >= stop:
                        continue
                    if runs:
                        ds = min(ds, stop - step)
                    m = nearest_ct(pcs, cont + off, 66, 92, avoid=pm)
                    pm = m
                    add(step, ds, m, mv, "mel", ov=.1, attack=.14, release=.3, nv=5, vib=1.2)
                    if take >= 2:
                        add(step, ds, m - 12, mv - .12, "mel_lo", ov=.1, attack=.16, release=.3, nv=4, vib=1.1)
                    if take == 3 and m + 12 <= 90:
                        add(step, ds, m + 12, mv - .22, "mel_hi", ov=.1, attack=.14, release=.3, nv=3, vib=1.2)
                if runs:
                    run(runs[0], runs[1], runs[2], cont + 3, mv + .05)
                if (take == 2 and k >= 4) or take == 3:          # rhythmic spiccato ostinato under the melody
                    lad = ladder(pcs, 60, 82)
                    mid = sorted(sorted(lad, key=lambda m: abs(m - 70))[:3])
                    for i in range(8):
                        if runs and runs[0] <= 2 * i:
                            continue
                        add(2 * i, 1.6, mid[[0, 1, 2, 1, 0, 1, 2, 1][i]], .42 + .05 * (i % 2 == 0), "ost", ov=0,
                            attack=.012, release=.07, nv=3, vib=0.0, bright=.8)
            elif kind == "bridge":
                prev = voice_chord(prev, b["chord"], sh, BED_R, root_bottom=14)
                bv = .44 + .035 * k
                for m in prev:
                    add(0, 16, m, bv, "bed", ov=.2, attack=.55, release=.5, nv=4)
                targets = [81, 84, 84, 83, 86, 88, 84, 86]
                m = nearest_ct(pcs, targets[k], 66, 92, avoid=pm)
                pm = m
                if k == 7:
                    add(0, 4, m, bv + .15, "mel", ov=.1, attack=.3, release=.3, nv=5, vib=1.3)
                    run(4, 2, 6, 86, bv + .2)
                else:
                    add(0, 16, m, bv + .14, "mel", ov=.15, attack=.5, release=.5, nv=5, vib=1.4)
                    if k >= 4:
                        add(0, 16, m - 12, bv + .02, "mel_lo", ov=.15, attack=.55, release=.5, nv=4, vib=1.3)
            plan += out
    return plan


def render_strings(active):
    bus = np.zeros((N, 2), np.float32)
    plan = strings_plan()
    for i, e in enumerate(plan):
        log_note("strings", e["bar"], e["m"])
        if not active(e["section"]):
            continue
        rng = np.random.default_rng([37, i])
        kw = {kk: e[kk] for kk in ("attack", "release", "vib", "nv", "bright") if kk in e}
        note = bowed(e["m"], e["d"], e["vel"], rng, **kw)
        put(bus, note, e["t"] + float(rng.normal(0, .007)), 1.0)
    return bus


def strings_chain(bus):
    x = bus.astype(np.float64)
    shape = []
    for s in SECS:
        if s["name"] in ("pre1", "pre2"):
            shape += seg_shape(s, .62, 1.0)
        elif s["name"] == "bridge":
            shape += seg_shape(s, .78, 1.12)
        elif s["name"] == "verse2":
            shape += seg_shape(s, .75, 1.25)
        else:
            shape += [(s["t0"], 1.0), (s["t1"] - .03, 1.0)]
    x *= level_curve("strings", shape)[:, None]
    return pedal(x, [HighpassFilter(140), HighpassFilter(140), PeakFilter(300, -2.0, 0.7), PeakFilter(520, 1.5, 0.8),
                     PeakFilter(3200, 1.2, 0.8), HighShelfFilter(7500, -4.0),
                     Chorus(rate_hz=0.38, depth=0.32, centre_delay_ms=9, mix=0.38),
                     Compressor(threshold_db=-24, ratio=2.0, attack_ms=25, release_ms=220),
                     Reverb(room_size=.76, damping=.55, wet_level=.27, dry_level=.82, width=1.0),
                     LowpassFilter(10500)])


# ================================================================== checks and CLI
def check_notes():
    bad = []
    for stem, bar, m in NOTELOG:
        b = TL[bar]
        if m % 12 not in S.chord_pcs(b["chord"], b["shift"]):
            bad.append((stem, bar, b["chord"], m))
    return bad


PARTS = dict(keys=(render_keys, keys_chain), pad=(render_pad, pad_chain), strings=(render_strings, strings_chain))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="", help="comma separated sections, e.g. chorus1,verse1 (writes to work/)")
    ap.add_argument("--parts", default="keys,pad,strings")
    a = ap.parse_args()
    only = [s for s in a.only.split(",") if s]
    names = {s["name"] for s in SECS}
    for s in only:
        if s not in names:
            sys.exit(f"unknown section {s}; have {sorted(names)}")
    active = active_filter(only)
    STEMS.mkdir(parents=True, exist_ok=True)
    WORK.mkdir(parents=True, exist_ok=True)
    for part in a.parts.split(","):
        t0 = time.time()
        render, chain = PARTS[part]
        raw = render(active)
        x = chain(raw)[:N] * BASE_GAIN[part]
        if x.shape[0] < N:
            x = np.concatenate([x, np.zeros((N - x.shape[0], 2), np.float32)])
        pk = float(np.max(np.abs(x)))
        if pk > 0.9:
            x = x * (0.9 / pk)
            print(f"  {part}: peak {pk:.2f} scaled to 0.9")
        x = x.astype(np.float32)
        if only:
            b0 = min(s["bar0"] for s in SECS if s["name"] in only)
            b1 = max(s["bar0"] + s["bars"] for s in SECS if s["name"] in only)
            i0, i1 = int(b0 * BAR * SR), min(N, int((b1 * BAR + S.TAIL) * SR))
            path = WORK / f"b2_{part}_{'+'.join(only)}.wav"
            wavfile.write(path, SR, x[i0:i1])
        else:
            path = STEMS / f"{part}.wav"
            assert x.shape == (N, 2)
            wavfile.write(path, SR, x)
        print(f"{part}: {path}  peak {float(np.max(np.abs(x))):.3f}  rms {float(np.sqrt(np.mean(x.astype(np.float64) ** 2))):.4f}"
              f"  ({time.time() - t0:.1f}s)")
    bad = check_notes()
    print(f"notes logged {len(NOTELOG)}, non-chord-tone notes {len(bad)}", bad[:5])


if __name__ == "__main__":
    main()
