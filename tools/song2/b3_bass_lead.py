"""B3 - picked electric bass (string model), synth lead and arpeggios for song 2.

Stems written to <data root>/stems: bass_pick.wav, lead.wav, arp.wav (stereo float32, structure.TOTAL_SAMPLES).

    python -W ignore b3_bass_lead.py                         # render everything into stems/
    python -W ignore b3_bass_lead.py --only chorus1,verse3   # only those sections (rest silent) into work/b3_*.wav
    python -W ignore b3_bass_lead.py --parts bass,arp        # restrict to some stems

Everything is synthesised: bass = Karplus-Strong style string loop (3-tap damping filter + Thiran allpass tuning,
triangle pluck + pick noise), parallel oversampled drive, EQ, compressor; lead = polyBLEP saw/pulse blend with
portamento, scoops, delayed vibrato, filter-envelope cross-fade, drive, chorus, ping-pong delay and reverb;
arp = detuned-saw plucks and FM bells with carve EQ per vocal density, ping-pong delay and reverb.
"""
import argparse
import sys
import time
from pathlib import Path

import numpy as np
import pedalboard as pb
from scipy.io import wavfile
from scipy.signal import butter, lfilter, resample_poly, sosfilt

sys.path.insert(0, str(Path(__file__).parent))
import structure as st  # noqa: E402

SR = st.SR
NT = st.TOTAL_SAMPLES
DATA = Path("/tmp/claude-0/-home-user-My-Claude-Work/5499eaa0-05e3-580c-9777-18ac2159b91f/scratchpad/song2")
STEMS, WORK = DATA / "stems", DATA / "work"
BEAT, S8, S16, BAR = st.BEAT, st.S8, st.S16, st.BAR
SEED = 3030

# overall stem gains (calibrated by measurement, see report)
BASS_GAIN = 4.5            # drives the soft clipper after the compressor (loudness / density)
LEAD_GAIN = 1.0
ARP_GAIN = 1.0
INTRO_LEAD = 0.4          # ARR says lead=0 in the intro, the brief asks for a short motif there: quiet override


# ====================================================================== helpers
def mtof(m):
    return 440.0 * 2 ** ((np.asarray(m, float) - 69) / 12)


_sos = {}


def _sf(kind, fc, order):
    key = (kind, round(float(fc), 1), order)
    if key not in _sos:
        _sos[key] = butter(order, min(float(fc), SR / 2 - 300) / (SR / 2), kind, output="sos")
    return _sos[key]


def lp(x, fc, order=2):
    return sosfilt(_sf("low", fc, order), x, axis=0)


def hp(x, fc, order=2):
    return sosfilt(_sf("high", fc, order), x, axis=0)


def rms(x):
    return float(np.sqrt(np.mean(np.square(x)) + 1e-20))


def put(bus, x, t, gain=1.0):
    i = int(round(t * SR))
    if i >= len(bus) or i + len(x) <= 0:
        return
    if i < 0:
        x, i = x[-i:], 0
    n = min(len(x), len(bus) - i)
    bus[i:i + n] += (x[:n] * gain).astype(bus.dtype)


def run_board(chain, x):
    """Pedalboard on (N,) or (N, 2) float arrays."""
    x = np.asarray(x, np.float32)
    if x.ndim == 1:
        return chain(x[None, :], SR)[0].astype(np.float64)
    return chain(np.ascontiguousarray(x.T), SR).T.astype(np.float64)


def os_shape(x, drive, bias=0.0, osr=4):
    """Oversampled tanh waveshaper (optionally asymmetric)."""
    y = resample_poly(x * drive, osr, 1)
    y = np.tanh(y + bias) - np.tanh(bias)
    return resample_poly(y, 1, osr)


def blep_saw(ph, dt):
    y = 2 * ph - 1
    m = ph < dt
    t = ph[m] / dt[m]
    y[m] -= 2 * t - t * t - 1
    m = ph > 1 - dt
    t = (ph[m] - 1) / dt[m]
    y[m] -= t * t + 2 * t + 1
    return y


def saw(freq, n, phase0=0.0):
    dt = np.full(n, float(freq) / SR) if np.isscalar(freq) else np.asarray(freq, float) / SR
    ph = (phase0 + np.cumsum(dt)) % 1.0
    return blep_saw(ph, dt)


def smooth_curve(arr, ms=40):
    c = np.exp(-1.0 / (ms * 1e-3 * SR))
    return lfilter([1 - c], [1, -c], arr)


def section_curve(fn):
    """Per-sample curve from fn(section dict) -> value, smoothed."""
    a = np.zeros(NT)
    for s in st.sections():
        a[int(s["t0"] * SR):min(NT, int(s["t1"] * SR))] = fn(s)
    return smooth_curve(a, 60)


def rngf(part, bar, extra=0):
    return np.random.default_rng([SEED, part, int(bar), int(extra)])


def pingpong(src, d_s, fb, taps, lp_hz=4200, hp_hz=300):
    """Echo-only stereo signal from a mono source, alternating channels, each repeat darker."""
    d = int(round(d_s * SR))
    out = np.zeros((len(src), 2))
    e = src
    for k in range(1, taps + 1):
        e2 = np.zeros_like(e)
        e2[d:] = e[:-d]
        e = hp(lp(e2, lp_hz, 1), hp_hz, 1) * fb
        main, other = (1, 0) if k % 2 else (0, 1)
        out[:, main] += e * 0.9
        out[:, other] += e * 0.25
    return out


def kick_times():
    p = WORK / "kick_times.npy"
    if not p.exists():
        return None
    a = np.load(p)
    if a.ndim != 2 or len(a) == 0:
        return None
    a = a[np.argsort(a[:, 0])]
    keep = [0]
    for i in range(1, len(a)):          # merge kick + 808 hits that coincide
        if a[i, 0] - a[keep[-1], 0] < 0.03:
            a[keep[-1], 1] = max(a[keep[-1], 1], a[i, 1])
        else:
            keep.append(i)
    return a[keep]


# ====================================================================== BASS
SCALE = [0, 2, 3, 5, 7, 8, 10]


def scale_pcs(shift):
    return {(9 + shift + i) % 12 for i in SCALE}


_TL = st.timeline()


def bass_root(b):
    """808 root (structure.root_midi, lo=29) + one octave: never the same octave as the 808."""
    return st.root_midi(b["chord"], b["shift"], lo=29) + 12


def bass_roots(bars):
    return [bass_root(b) for b in bars]


def step_time(t0, q, kind):
    """Time of 16th step q of a bar; trap verses are swung (st.SWING = share of each 8th taken by its first 16th)."""
    if kind == "verse":
        return t0 + (q // 2) * S8 + (q % 2) * st.SWING * S8
    return t0 + q * S16


def quant_step(t, t0, kind):
    return int(np.argmin([abs(t - step_time(t0, q, kind)) for q in range(16)]))


def ks_string(f, n, rng, u=0.06, t60=2.5, beta=0.14, noise=0.3, fc=2000.0):
    """String loop: output = displacement at the bridge. Loop = delay L + 3-tap damping + one-pole low-pass (fc, so
    the pick transient's highs die within a few periods) + Thiran allpass for fractional tuning. The loop is run
    block-wise (one period per lfilter call)."""
    P = SR / f
    p1 = float(np.exp(-2 * np.pi * fc / SR))
    fixed = 1.0 + p1 / (1 - p1)                      # delay of 3-tap + one-pole at low frequencies (samples)
    L = int(np.floor(P - fixed - 0.5))
    d = P - L - fixed                                # fractional delay of the allpass in [0.5, 1.5)
    a = (1 - d) / (1 + d)
    g = 0.001 ** (P / SR / t60)
    h = np.array([u, 1 - 2 * u, u]) * g
    B = np.convolve(np.convolve(h, [1 - p1]), [a, 1.0])
    A = np.convolve([1.0, -p1], [1.0, a])
    # excitation: triangle pluck at beta + band-limited noise (pick scrape)
    pk = max(2, int(round((beta + rng.normal(0, .008)) * L)))
    x = np.arange(L)
    tri = np.where(x < pk, x / pk, (L - x) / (L - pk))
    tri = np.convolve(np.r_[tri, tri[:8]], np.ones(5) / 5, "same")[:L]
    tri = tri - tri.mean()
    nz = hp(lp(rng.normal(size=L), 3500, 1), 400, 1)
    e = tri / (rms(tri) + 1e-12) + noise * nz / (rms(nz) + 1e-12)
    e -= e.mean()
    nb = n // L + 2
    out = np.empty(nb * L)
    out[:L] = e
    zi = np.zeros(max(len(A), len(B)) - 1)
    cur = e
    for k in range(1, nb):
        cur, zi = lfilter(B, A, cur, zi=zi)
        out[k * L:(k + 1) * L] = cur
    return out[:n]


def bass_note(nt, rng):
    midi, vel, dur, style = nt["m"], nt["v"], nt["dur"], nt["st"]
    f = float(mtof(midi)) * 2 ** (rng.normal(0, 1.5) / 1200)
    if style == "g":                                    # dead / ghost note: short pitched thud, rings into the gap
        n = int(.22 * SR)
        y = ks_string(f, n, rng, u=.25, t60=.14, beta=.2, noise=.6, fc=1100.)
        y = y / (np.max(np.abs(y[:int(.02 * SR)])) + 1e-9) * np.exp(-np.arange(n) / SR / .055)
        return y * (0.55 * vel)
    slide = nt.get("slide", 0.0)
    pad = 0.25 if slide else 0.0
    n = int((dur + .06 + pad) * SR)
    if style == "m":                                    # palm mute
        y = ks_string(f, n, rng, u=.21, t60=.5, beta=.12, noise=.3, fc=900. + 1200. * vel)
    else:
        y = ks_string(f, n, rng, u=.05 + .06 * (1 - vel), t60=3.0, beta=.14 + .02 * (1 - vel), noise=.25 + .2 * vel,
                      fc=700. + 2000. * vel ** 2)
    y = y / (np.max(np.abs(y[:int(.03 * SR)])) + 1e-9)
    if slide:                                           # slide up into the note from `slide` semitones below
        t = np.arange(n) / SR
        ratio = 2 ** (-(slide / 12) * np.exp(-t / .07))
        pos = np.cumsum(ratio)
        y = np.interp(pos, np.arange(n), y)[:int((dur + .06) * SR)]
        n = len(y)
    t = np.arange(n) / SR
    y = y * np.where(t < dur, 1.0, np.exp(-(t - dur) / .012))      # hand damps the string
    # pick click
    nc = int(.005 * SR)
    cl = lp(hp(rng.normal(size=nc), 900, 2), 3500, 1) * np.exp(-np.arange(nc) / SR / .0016)
    y[:nc] += cl / (rms(cl) + 1e-9) * 0.15 * vel
    return y * (vel ** 0.8)


GROOVE = {
    "A": {0: (0, 1.0), 2: (0, .62), 4: (0, .92), 6: (0, .72), 8: (0, .98), 10: (0, .62), 12: (0, .9), 14: (0, .74)},
    "B": {0: (0, 1.0), 2: (0, .62), 4: (0, .9), 6: (12, .86), 8: (0, .98), 10: (0, .62), 12: (0, .9), 14: (12, .8)},
    "C": {0: (0, 1.0), 3: (0, .5), 4: (0, .9), 6: (0, .82), 8: (0, .98), 10: (7, .66), 12: (0, .9), 14: (0, .72)},
    "D": {0: (0, 1.0), 2: (0, .62), 4: (0, .92), 6: (0, .86), 8: (12, .92), 10: (0, .6), 12: (0, .9), 13: (0, .5), 14: (7, .78)},
    "E": {0: (0, 1.0), 6: (0, .9), 8: (0, .98), 12: (0, .9), 14: (0, .7)},
}


def pick_groove(k, n, take, rng):
    if k == 0:
        return "E" if take == 0 else "A"
    base = {1: "A", 2: "B", 3: "A", 4: "C", 5: "A", 6: "B", 7: "A"}[k % 8]
    if take >= 1 and rng.random() < .45:
        base = rng.choice(["A", "B", "C", "D"])
    if take >= 2 and k in (5, 6):
        base = "D"
    return base


def approach(nr, spc):
    above = nr + 2 if (nr + 2) % 12 in spc else nr + 1
    return above, nr - 1


def scale_run(top, count, spc):
    seq, m = [], top
    while len(seq) < count:
        if m % 12 in spc:
            seq.append(m)
        m -= 1
    return seq


def bass_section(sec, bars, kt, take):
    """Note list [dict(t, m, v, dur, st, slide)] for one section."""
    roots = bass_roots(bars)
    after = _TL[bars[-1]["bar"] + 1] if bars[-1]["bar"] + 1 < len(_TL) else None
    if after is not None:
        roots.append(bass_root(after))
    notes = []
    for bi, b in enumerate(bars):
        rng = rngf(1, b["bar"])
        r = roots[bi]
        nr = roots[bi + 1] if bi + 1 < len(roots) else r
        spc = scale_pcs(b["shift"])
        t0, k, n, kind = b["t0"], b["k"], b["n"], b["kind"]
        # kicks in this bar, quantised to 16ths (exact time kept)
        K = {}
        if kt is not None:
            m = (kt[:, 0] >= t0 - .04) & (kt[:, 0] < t0 + BAR - .04)
            for tk, vk in kt[m]:
                q = quant_step(tk, t0, kind)
                if abs(tk - step_time(t0, q, kind)) < .06 and q not in K:
                    K[q] = (float(tk), float(np.clip(vk, .3, 1.0)))
        else:
            fallback = [0, 6, 8] if kind == "chorus" else [0, 6, 8, 11]
            K = {q: (step_time(t0, q, kind), .9) for q in fallback}
        S = {}
        last_bar = k == n - 1
        if kind == "chorus":
            g = pick_groove(k, n, take, rng)
            for q, (iv, v) in GROOVE[g].items():
                S[q] = dict(m=r + iv, v=v, st="n")
            for q, (tk, vk) in K.items():
                if q in S:
                    S[q]["v"] = max(S[q]["v"], .82 + .18 * vk)
                    S[q]["kt"] = tk
                else:                                   # kick off the 8th grid (pickup kicks): follow its weight
                    S[q] = dict(m=r, v=.5 + .45 * vk, st="n", kt=tk)
            pg = [.1, .18, .26][take]
            ng = 0
            for q in (3, 5, 7, 9, 11, 13, 15):
                if ng < 2 and q not in S and ((q - 1) in S or (q + 1) in S) and rng.random() < pg:
                    S[q] = dict(m=r, v=.4, st="g")
                    ng += 1
            if take >= 1 and k % 4 in (1, 2) and rng.random() < .5 and 14 in S:
                S[14]["slide"] = 2.0
            if take == 2 and k >= 4 and 7 not in S and rng.random() < .6:      # 16th push
                S[7] = dict(m=r + 12, v=.62, st="n")
            ab, bl = approach(nr, spc)
            if last_bar:
                for q in [q for q in S if q >= 8]:
                    del S[q]
                run = scale_run(r + 12, 4, spc)
                S[8] = dict(m=r, v=.95, st="n")
                S[10] = dict(m=r + 12, v=.85, st="n")
                S[12] = dict(m=run[1], v=.75, st="n")
                S[13] = dict(m=run[2], v=.7, st="n")
                S[14] = dict(m=r, v=1.0, st="n", stop=True)
            elif k % 4 == 3:
                ftype = rng.integers(0, 3) if take else 0
                for q in [q for q in S if q >= 12]:
                    del S[q]
                if ftype == 0:
                    S[12] = dict(m=r, v=.9, st="n")
                    S[13] = dict(m=r, v=.4, st="g")
                    S[14] = dict(m=ab, v=.8, st="n")
                    S[15] = dict(m=bl, v=.85, st="n")
                elif ftype == 1:
                    run = scale_run(r + 12, 4, spc)
                    for i, q in enumerate((12, 13, 14, 15)):
                        S[q] = dict(m=run[i], v=[.9, .62, .7, .85][i], st="n")
                else:
                    S[12] = dict(m=r + 12, v=.9, st="n")
                    S[14] = dict(m=r + 7, v=.8, st="n")
                    S[15] = dict(m=bl, v=.85, st="n")
        else:                                       # verse2 / verse3
            kq = sorted(K)
            ab, bl = approach(nr, spc)
            if take == 2:                           # verse3: heavy chug with the palm-muted guitar, accents on the kicks
                dense = k >= 2
                for q in range(0, 16, 2):
                    if dense or q % 4 == 0:
                        S[q] = dict(m=r, v=.62 + (.1 if q % 4 == 0 else 0), st="m")
                for q, (tk, vk) in K.items():
                    S[q] = dict(m=r, v=.82 + .18 * vk, st="n" if q in (0, 8) else "m", kt=tk)
                for q in list(S):
                    if q % 4 == 2 and "kt" not in S[q] and rng.random() < .22:
                        S[q].update(m=r + 12, st="n", v=.8)
                if k % 2 == 1 and 15 not in S and rng.random() < .6:
                    S[15] = dict(m=r + 12, v=.62, st="m")
            else:                                   # verse2: answer the kick instead of doubling it
                if 0 in K:
                    S[0] = dict(m=r, v=.85, st="m", kt=K[0][0])
                free = [q for q in (2, 3, 6, 7, 10, 11, 14, 15) if all(abs(q - o) >= 2 for o in kq)]
                rng.shuffle(free)
                n_ans = 2 + (k >= 4) + (k % 2)
                for j, q in enumerate(sorted(free[:n_ans])):
                    S[q] = dict(m=r + (12 if rng.random() < .25 else 0), v=.66 + .14 * rng.random(), st="m")
                    if j == n_ans - 1:
                        S[q]["st"] = "n"
                        S[q]["v"] = .82
            if last_bar:
                for q in [q for q in S if q >= 12]:
                    del S[q]
                S[12] = dict(m=r, v=.9, st="m")
                S[14] = dict(m=ab, v=.8, st="n")
                S[15] = dict(m=bl, v=.9, st="n")
        # to timed notes
        qs = sorted(S)
        times = []
        for q in qs:
            e = S[q]
            if "kt" in e:
                tt = e["kt"] + .002 + rng.normal(0, .0015)
            else:
                tt = step_time(t0, q, kind) + .004 + rng.normal(0, .005 if e["st"] != "g" else .008)
            times.append(max(tt, t0 - .02))
        for i, q in enumerate(qs):
            e = S[q]
            if i + 1 < len(qs):
                gap = times[i + 1] - times[i]
            else:
                gap = t0 + BAR - times[i]
            if e["st"] == "g":
                dur = float(np.clip(gap * .9, .05, .12))
            elif e.get("stop"):
                dur = S16 * 1.4
            else:
                dur = float(np.clip(gap * .94 - .012, .07, 1.4))
            notes.append(dict(t=times[i], m=int(e["m"]), v=float(np.clip(e["v"] * (1 + rng.normal(0, .06)), .2, 1.0)),
                              dur=dur, st=e["st"], slide=e.get("slide", 0.0)))
    return notes


def bass_master(x):
    x = hp(x, 36, 2)
    low = lp(x, 180, 2)
    mid = x - low
    drv = lp(os_shape(mid, 5.5, bias=.22), 4000, 2)                 # grit: hard asymmetric drive on the mids, fizz removed
    drv *= rms(mid) / (rms(drv) + 1e-12)
    x = low + .3 * mid + .7 * drv
    chain = pb.Pedalboard([
        pb.HighpassFilter(50),
        pb.LowShelfFilter(cutoff_frequency_hz=90, gain_db=-1.5),
        pb.PeakFilter(cutoff_frequency_hz=300, gain_db=-2.5, q=1.0),
        pb.PeakFilter(cutoff_frequency_hz=850, gain_db=3.0, q=.9),
        pb.PeakFilter(cutoff_frequency_hz=1600, gain_db=1.0, q=1.0),
        pb.HighShelfFilter(cutoff_frequency_hz=3000, gain_db=-2.0),
        pb.LowpassFilter(4800),
        pb.Compressor(threshold_db=-27, ratio=5.0, attack_ms=5, release_ms=80),
    ])
    return run_board(chain, x)


def render_bass(sel, kt):
    tl = st.timeline()
    bus = np.zeros(NT + SR)
    gain = np.zeros(NT + SR)
    for s in st.sections():
        lvl = s["arr"]["bass_pick"]
        if lvl <= 0 or (sel and s["name"] not in sel):
            continue
        bars = [b for b in tl if b["section"] == s["name"]]
        take = {"chorus1": 0, "chorus2": 1, "chorus3": 2, "verse2": 1, "verse3": 2}[s["name"]]
        for nt in bass_section(s, bars, kt, take):
            rng = np.random.default_rng([SEED, 11, int(nt["t"] * 1000), nt["m"]])
            put(bus, bass_note(nt, rng), nt["t"])
        gain[int(s["t0"] * SR) - 2000:int(s["t1"] * SR) + 2000] = lvl
    gain = smooth_curve(gain, 25)
    y = bass_master(bus)
    y = os_shape(y * BASS_GAIN, 1.0, osr=4) * gain * .86            # loud, dense soft clip first, then the ARR level
    y = y[:NT]
    return np.stack([y, y], 1)


# ====================================================================== LEAD
LEAD_P = dict(atk=.006, dec=.12, sus=.86, rel=.12, tau=.032, vib_rate=5.9, vib_depth=14., vib_delay=.25, vib_ramp=.25,
              fbase=2300., famt=5000., fdec=.1)

# short answering licks (16th steps from the bar start, MIDI for shift 0, length in 16ths): chorus bar 4 (question,
# ends on the 5th of Am), chorus bar 8 (closing, rising to the high A) and the post-hook (G bar, rising to the root)
ANSWERS = {"c4": [(12, 72, 1), (13, 76, 1), (14, 79, 1), (15, 76, 1)],
           "c8": [(12, 76, 1), (13, 79, 1), (14, 81, 2)],
           "post": [(12, 71, 1), (13, 74, 1), (14, 79, 2)]}


def hook_notes(t0, shape, final, rng, mode, lift=12, answer=None):
    """Notes of one hook bar (slots on the eighth grid), `mode` = vocal (re-articulate) or inst (merge repeats)."""
    out = []
    pitches = [p + lift for p in shape]
    fin = final + lift
    i = 0
    while i < (6 if answer else 7):                    # an answering lick replaces the doubling of the last beat
        p = pitches[i]
        strong = i % 2 == 0
        dur = S8 * 0.93
        v = 1.0 if strong else .74
        if mode == "inst" and strong and i + 1 < 7 and pitches[i + 1] == p:
            dur = 2 * S8 * .96
            i2 = i + 2
        else:
            i2 = i + 1
        if i > 0 and mode == "vocal" and pitches[i - 1] == p and not strong:
            v = .6
        if i == 6:
            if fin == p:
                dur = 2 * S8 - .03
        out.append(dict(t=t0 + i * S8 + .004 + rng.normal(0, .005), dur=dur - .004, midi=p, vel=v * (1 + rng.normal(0, .05))))
        i = i2
    if answer:
        for off, m, d in answer:
            out.append(dict(t=t0 + off * S16 + .003 + rng.normal(0, .003), dur=d * S16 * .88 - .004, midi=m,
                            vel=.95 + .05 * rng.random(), leg=False))
    elif fin != pitches[6]:
        out.append(dict(t=t0 + 7 * S8 + .004 + rng.normal(0, .005), dur=S8 - .03, midi=fin, vel=.85))
    return out


def lead_section_notes(s, bars):
    notes = []
    kind = s["kind"]
    for b in bars:
        rng = rngf(2, b["bar"])
        t0 = b["t0"]
        if kind == "chorus":
            shape, final = st.hook_for(b)
            ans = {3: "c4", 7: "c8"}.get(b["k"])
            ans = [(o, m + b["shift"], d) for o, m, d in ANSWERS[ans]] if ans else None
            notes += hook_notes(t0, shape, final, rng, "vocal", answer=ans)
        elif kind == "post":
            shape, final = st.hook_for(dict(kind="chorus", k=b["k"], shift=b["shift"]))
            ans = ANSWERS["post"] if b["k"] == 1 else None
            notes += hook_notes(t0, shape, final, rng, "inst", answer=ans)
        elif kind == "intro":
            if b["k"] == 1:
                seq = [(4, 69, 1.5), (5.5, 72, .5), (6, 74, 2.0)]
            elif b["k"] == 3:                                  # chirpy G arpeggio up into the verse
                seq = [(4, 71, .5), (4.5, 74, .5), (5, 79, .5), (5.5, 83, 2.5)]
            else:
                continue
            for sl, m, d in seq:
                notes.append(dict(t=t0 + sl * S8 + .004 + rng.normal(0, .006), dur=d * S8 * .96, midi=m, vel=.85,
                                  **({"leg": False} if b["k"] == 3 else {})))
    notes.sort(key=lambda x: x["t"])
    prev = None
    for nt in notes:                                   # legato / portamento between touching notes
        if "leg" not in nt:
            nt["leg"] = bool(prev is not None and nt["t"] - (prev["t"] + prev["dur"]) < .05 and nt["midi"] != prev["midi"])
        prev = nt
    return notes


def synth_lead(notes, t_a, t_b, p, seed):
    rng = np.random.default_rng(seed)
    N = int((t_b - t_a + .8) * SR)
    t = np.arange(N) / SR
    pitch = np.full(N, float(notes[0]["midi"]))
    amp, fenv, vibd = np.zeros(N), np.zeros(N), np.zeros(N)
    starts = [int(round((nt["t"] - t_a) * SR)) for nt in notes]
    for i, nt in enumerate(notes):
        s0 = starts[i]
        s_next = starts[i + 1] if i + 1 < len(notes) else N
        pitch[s0:s_next] = nt["midi"]
        m = min(N - s0, int(.35 * SR))
        loc = np.arange(m) / SR
        if nt["leg"]:
            pitch[s0:s0 + m] += (notes[i - 1]["midi"] - nt["midi"]) * np.exp(-loc / p["tau"])
        else:
            pitch[s0:s0 + m] += -.3 * np.exp(-loc / .03)
        dn = nt["dur"]
        gap = (notes[i + 1]["t"] - nt["t"] - dn) if i + 1 < len(notes) else 1.0
        rel = float(np.clip(gap, .012, p["rel"]))
        i_end = min(N, s0 + int((dn + rel) * SR))
        loc2 = np.arange(i_end - s0) / SR
        env = np.minimum(1, loc2 / p["atk"]) * (p["sus"] + (1 - p["sus"]) * np.exp(-loc2 / p["dec"]))
        env = env * np.where(loc2 > dn, np.exp(-(loc2 - dn) / (rel / 4.0)), 1.0)
        env[-int(.003 * SR):] *= np.linspace(1, 0, min(len(env), int(.003 * SR)))
        amp[s0:i_end] += env * nt["vel"]
        fenv[s0:i_end] = np.maximum(fenv[s0:i_end], np.exp(-loc2 / p["fdec"]) * (0.5 if nt["leg"] else 1.0) * nt["vel"])
        vibd[s0:i_end] = np.clip((loc2 + (.2 if nt["leg"] else 0) - p["vib_delay"]) / p["vib_ramp"], 0, 1) * p["vib_depth"]
    vib = np.sin(2 * np.pi * p["vib_rate"] * t + rng.random() * 6.28) * vibd / 100.0
    pm = pitch + vib
    f = mtof(pm)
    dt = f / SR
    ph1 = (rng.random() + np.cumsum(dt)) % 1.0
    ph2 = (rng.random() + np.cumsum(dt * 2 ** (6 / 1200))) % 1.0
    ph3 = (rng.random() + np.cumsum(dt * 2 ** (-6 / 1200))) % 1.0
    pw = .5 + .08 * np.sin(2 * np.pi * 4.2 * t)                  # fast PWM: chiptune-like shimmer
    sq = blep_saw(ph1, dt) - blep_saw((ph1 + pw) % 1.0, dt)
    ph4 = (2 * ph1) % 1.0
    sq_up = blep_saw(ph4, 2 * dt) - blep_saw((ph4 + .5) % 1.0, 2 * dt)
    sw = (blep_saw(ph1, dt) + .7 * blep_saw(ph2, dt) + .7 * blep_saw(ph3, dt)) / 2.4
    osc = .55 * sq + .34 * sw + .09 * sq_up
    osc = hp(osc, 150, 2)
    cuts = [600., 1200., 2400., 4800., 9000.]
    F = np.stack([lp(osc, c, 2) for c in cuts])
    fc = p["fbase"] * (f / 330.0) ** .5 + p["famt"] * fenv
    x = np.clip(np.log2(np.maximum(fc, 601.) / 600.), 0, 3.95)
    i = np.floor(x).astype(int)
    fr = x - i
    ar = np.arange(N)
    y = F[i, ar] * (1 - fr) + F[i + 1, ar] * fr
    return y * amp, t_a


def stereo_send_fx(dry, delay_send, rev_send, d_s, fb, taps, rev_kw, echo_lp=4200, echo_hp=300):
    """dry: (N,2). Adds ping-pong echoes + reverb from send curves. Returns (N,2)."""
    mono = dry.mean(axis=1)
    echo = pingpong(mono * delay_send, d_s, fb, taps, echo_lp, echo_hp)
    rev_in = (dry + echo * .8) * rev_send[:, None]
    rev = run_board(pb.Pedalboard([pb.Reverb(wet_level=1.0, dry_level=0.0, **rev_kw)]), rev_in)
    return dry + echo + rev


def render_lead(sel):
    tl = st.timeline()
    bus = np.zeros(NT + SR)
    for s in st.sections():
        if sel and s["name"] not in sel:
            continue
        a = s["arr"]["lead"]
        if s["kind"] == "intro":
            a = INTRO_LEAD
        if a <= 0:
            continue
        bars = [b for b in tl if b["section"] == s["name"]]
        notes = lead_section_notes(s, bars)
        if not notes:
            continue
        p = dict(LEAD_P)
        if s["kind"] == "post":
            p.update(tau=.05, vib_depth=18., fbase=2600., famt=5200., rel=.2, sus=.9)
        elif s["kind"] == "intro":
            p.update(tau=.05, vib_depth=16., fbase=1900., famt=3600., rel=.3, atk=.01)
        else:                                          # chorus: later takes a bit wider / brighter / more vibrato
            tk = {"chorus1": 0, "chorus2": 1, "chorus3": 2}[s["name"]]
            p.update(vib_depth=12. + 2 * tk, famt=4800. + 500 * tk, tau=.03 + .006 * tk)
        t_a = notes[0]["t"] - .02
        t_b = notes[-1]["t"] + notes[-1]["dur"] + .3
        y, ta = synth_lead(notes, t_a, t_b, p, SEED + s["bar0"])
        put(bus, y, ta, a)
    # shape: drive, EQ, compression
    x = bus[:NT]
    drv = os_shape(x, 2.0)
    act = np.abs(x) > 1e-4
    if np.any(act):
        drv *= rms(x[act]) / (rms(drv[act]) + 1e-12)
    x = .8 * x + .4 * drv
    chain = pb.Pedalboard([
        pb.HighpassFilter(240),
        pb.PeakFilter(cutoff_frequency_hz=420, gain_db=-1.5, q=.8),
        pb.PeakFilter(cutoff_frequency_hz=2800, gain_db=1.5, q=.9),
        pb.HighShelfFilter(cutoff_frequency_hz=6500, gain_db=-3.0),
        pb.LowpassFilter(10000),
        pb.Compressor(threshold_db=-20, ratio=3.0, attack_ms=8, release_ms=120),
    ])
    x = run_board(chain, x)
    st_dry = run_board(pb.Pedalboard([pb.Chorus(rate_hz=.7, depth=.2, centre_delay_ms=8.0, feedback=0.0, mix=.28)]),
                       np.stack([x, x], 1))
    dsend = section_curve(lambda s: {"post": .5, "intro": .55, "chorus": .2}.get(s["kind"], .2))
    rsend = section_curve(lambda s: {"post": .42, "intro": .5, "chorus": .17}.get(s["kind"], .17))
    out = stereo_send_fx(st_dry, dsend, rsend, 3 * S16, .38, 6, dict(room_size=.62, damping=.55, width=1.0))
    return out * LEAD_GAIN


# ====================================================================== ARP
def arp_pluck(f, dec, vel, rng, duty=.5):
    """Pixel pluck: square / narrow-pulse voice (two detuned copies = L/R), tiny 'boing' pitch drop, stepped decay
    like an 8-bit envelope, low-passed so it stays bright but not shrill."""
    n = int(min(dec * 5 + .05, 1.4) * SR)
    t = np.arange(n) / SR
    e0 = np.exp(-t / dec)
    env = np.round(e0 * 9) / 9
    env = np.convolve(env, np.ones(int(.0008 * SR)) / int(.0008 * SR), "same") * (1 - np.exp(-t / .0008))
    bright = min(7000., f * 8.0) * (.7 + .5 * vel)
    ch = []
    for det in (-4.0, 4.0):
        ff = f * 2 ** (det / 1200) * (1 + .05 * np.exp(-t / .012))
        dt = ff / SR
        ph = (rng.random() + np.cumsum(dt)) % 1.0
        y = blep_saw(ph, dt) - blep_saw((ph + duty) % 1.0, dt)
        ph2 = (2 * ph) % 1.0
        y += .22 * (blep_saw(ph2, 2 * dt) - blep_saw((ph2 + .5) % 1.0, 2 * dt))
        ch.append(lp(y, bright, 2) * env)
    return np.stack(ch, 1) * .42


def arp_bell(f, dec, vel, rng):
    """Music-box / pixel chime: FM bell plus a short square 'ping' an octave up."""
    n = int(min(dec * 5 + .1, 2.2) * SR)
    t = np.arange(n) / SR
    env = (1 - np.exp(-t / .002)) * np.exp(-t / dec)
    ch = []
    for det in (-2.5, 2.5):
        ff = f * 2 ** (det / 1200)
        ph0 = rng.random() * 6.28
        mod = np.sin(2 * np.pi * ff * 3.51 * t + ph0) * (.5 + 1.8 * vel * np.exp(-t / .12))
        y = np.sin(2 * np.pi * ff * t + mod) + .25 * np.sin(2 * np.pi * ff * 2.76 * t + .4 * mod) * np.exp(-t / .25)
        y = y * env
        m = min(n, int(.25 * SR))
        dt = np.full(m, 2 * ff / SR)
        ph = (rng.random() + np.cumsum(dt)) % 1.0
        ping = lp(blep_saw(ph, dt) - blep_saw((ph + .5) % 1.0, dt), 6000, 2) * np.exp(-t[:m] / .07) * .16
        y[:m] += ping
        ch.append(y)
    return np.stack(ch, 1) * .42


def arp_tones(chord, shift, base=60):
    r, t3, f5 = st.chord_tones(chord, shift, base)
    return [r, t3, f5, r + 12, t3 + 12, f5 + 12, r + 24 if r + 24 <= 88 else r + 12]


U16 = [[0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 2, 3, 4, 3, 2, 1],
       [0, 2, 1, 3, 2, 4, 3, 5, 4, 5, 3, 4, 2, 3, 1, 2],
       [2, 3, 4, 5, 4, 3, 2, 3, 0, 1, 2, 3, 4, 5, 4, 3]]
E8 = [[0, 1, 2, 3, 2, 1, 2, 3], [0, 2, 4, 2, 5, 2, 4, 2], [3, 2, 4, 3, 5, 4, 3, 2], [0, 2, 1, 3, 2, 4, 3, 5]]


def arp_bar(b, take, rng):
    """List of (step, tone index, dec seconds, vel, voice) for one bar."""
    kind, k, n = b["kind"], b["k"], b["n"]
    ev = []
    pick = lambda lst: lst[int(rng.integers(len(lst)))]
    if kind == "intro":
        if k == 0:
            ev = [(0, 3, 1.4, .7, "bell"), (6, 5, 1.2, .55, "bell"), (10, 4, 1.2, .6, "bell")]
        elif k in (1, 2):
            sq = pick(E8)
            ev = [(2 * i, sq[i] + 1, .5, .55 + .12 * (i % 2 == 0), "bell" if i % 4 == 0 else "pluck") for i in range(8)]
        else:
            sq = U16[0]
            ev = [(i, sq[i], .22, .4 + .5 * i / 15, "pluck") for i in range(16)]
    elif kind == "verse":
        hi = 3
        if take == 0:
            ev = [(0, hi + 1, 1.0, .6, "bell"), (6, hi + 2, .8, .5, "bell"), (10, hi, .8, .5, "bell")]
            if k % 2 == 1:
                ev.append((13, hi + 2, .6, .4, "bell"))
        elif take == 1:
            ev = [(0, hi, .5, .6, "pluck"), (3, hi + 1, .5, .5, "pluck"), (6, hi + 2, .5, .55, "pluck"),
                  (10, hi + 1, .5, .5, "pluck"), (12, hi + 2, .6, .45, "bell")]
        else:
            ev = [(2 * i, [3, 4, 5, 4][i % 4] if k % 2 == 0 else [3, 5, 4, 5][i % 4], .3, .5 + .15 * (i % 2 == 0), "pluck") for i in range(8)]
        if k == n - 1:
            ev = [e for e in ev if e[0] < 8] + [(12 + j, [3, 4, 5, 5][j], .22, .35 + .15 * j, "pluck") for j in range(4)]
    elif kind == "pre":
        if k == 0:
            sq = pick(E8)
            ev = [(2 * i, sq[i], .4, .5 + .1 * (i % 2 == 0), "pluck") for i in range(8)]
        elif k == 1:
            ev = [(i, U16[1][i], .22, .45 + .1 * (i % 4 == 0), "pluck") for i in range(16)]
        elif k == 2:
            ev = [(i, U16[0][i], .2, .5 + .12 * (i % 4 == 0), "pluck") for i in range(16)]
        else:
            ev = [(i, min(6, 1 + i // 3), .18, .45 + .5 * i / 15, "pluck") for i in range(16)]
    elif kind == "chorus":
        if take <= 1:
            sq = E8[(k + take) % 4]
            ev = [(2 * i, sq[i], .34, .62 if i % 2 == 0 else .42, "pluck") for i in range(8)]
            ev += [(2 * i, sq[i] + 3 if sq[i] < 4 else sq[i], 1.0, .28, "bell") for i in (0, 4)]
            if take == 1 and k % 2 == 1:
                ev += [(2 * i + 1, sq[(i + 1) % 8], .2, .3, "pluck") for i in range(8) if i % 2 == 1]
        else:
            sq = U16[k % 3]
            ev = [(i, sq[i], .2, .62 if i % 4 == 0 else (.5 if i % 2 == 0 else .38), "pluck") for i in range(16)]
            ev += [(i, min(6, sq[i] + 3), 1.0, .28, "bell") for i in (0, 8)]
        if k == n - 1:
            ev = [e for e in ev if e[0] < 12] + [(12 + j, [2, 3, 4, 5][j], .18, .5 + .1 * j, "pluck") for j in range(4)]
    elif kind == "post":
        sq = U16[(k + take) % 3]
        ev = [(i, sq[i], .22, .66 if i % 4 == 0 else (.52 if i % 2 == 0 else .4), "pluck") for i in range(16)]
        ev += [(i, min(6, sq[i] + 3), 1.2, .32, "bell") for i in (0, 6, 8)]
    elif kind == "bridge":
        if k < 4:
            ev = [(q, [3, 5, 4, 5, 3, 4][j % 6] if k % 2 == 0 else [4, 3, 5, 3, 4, 5][j % 6], 1.0, .55 - .05 * (j % 2), "bell")
                  for j, q in enumerate((0, 3, 6, 8, 11, 14))]
        elif k < 7:
            sq = U16[(k + take) % 3]
            ev = [(i, sq[i], .22, .5 + .12 * (i % 4 == 0), "pluck") for i in range(16)]
        else:
            ev = [(i, min(6, 1 + i // 3), .18, .45 + .5 * i / 15, "pluck") for i in range(16)]
    else:                                              # outro: sparse bells, fading
        fade = 1.0 - .22 * k
        if k < 3:
            ev = [(0, 3 + k % 2, 1.6, .6 * fade, "bell"), (6, 5, 1.4, .5 * fade, "bell"), (10, 4, 1.4, .5 * fade, "bell")]
        else:
            ev = [(0, 4, 2.0, .35, "bell")]
    return ev


ARP_BUS = {"verse": "verse", "pre": "mid", "chorus": "mid", "bridge": "mid", "intro": "open", "post": "open", "outro": "open"}


def render_arp(sel):
    tl = st.timeline()
    buses = {k: np.zeros((NT + SR, 2), np.float32) for k in ("verse", "mid", "open")}
    for b in tl:
        if sel and b["section"] not in sel:
            continue
        lvl = b["arr"]["arp"]
        if lvl <= 0:
            continue
        take = {"chorus1": 0, "chorus2": 1, "chorus3": 2, "verse1": 0, "verse2": 1, "verse3": 2, "post1": 0,
                "post2": 1, "pre1": 0, "pre2": 1}.get(b["section"], 0)
        rng = rngf(3, b["bar"])
        tones = arp_tones(b["chord"], b["shift"], 57 if b["kind"] == "verse" else 60)
        ev = arp_bar(b, take, rng)
        bus = buses[ARP_BUS[b["kind"]]]
        for step, idx, dec, vel, voice in ev:
            midi = tones[min(idx, len(tones) - 1)]
            f = float(mtof(midi))
            v = float(np.clip(vel * (1 + rng.normal(0, .08)), .1, 1.0))
            tt = step_time(b["t0"], step, b["kind"]) + rng.normal(0, .0035)
            r2 = np.random.default_rng([SEED, 33, int(round(tt * 1000)) + 1000, midi])
            y = (arp_pluck(f, dec * .45, v, r2, .5 if idx % 2 == 0 else .25) if voice == "pluck"
                 else arp_bell(f, dec, v, r2))
            pan = float(np.clip(.5 + .36 * np.sin(2 * np.pi * (step + 16 * b["bar"]) / 5.0) + r2.normal(0, .05), .1, .9))
            gl, gr = np.cos(pan * np.pi / 2) * 1.4142, np.sin(pan * np.pi / 2) * 1.4142
            y = y * np.array([gl, gr]) * (v ** 1.2) * lvl
            put(bus, y, tt)
    eqs = {
        "verse": pb.Pedalboard([pb.HighpassFilter(520), pb.PeakFilter(cutoff_frequency_hz=2200, gain_db=-4.0, q=.7)]),
        "mid": pb.Pedalboard([pb.HighpassFilter(380), pb.PeakFilter(cutoff_frequency_hz=2000, gain_db=-2.0, q=.7)]),
        "open": pb.Pedalboard([pb.HighpassFilter(260)]),
    }
    dry = np.zeros((NT, 2))
    for key, bus in buses.items():
        if np.any(bus):
            dry += run_board(eqs[key], bus[:NT])
    dry = run_board(pb.Pedalboard([pb.HighShelfFilter(cutoff_frequency_hz=5500, gain_db=-2.5),
                                   pb.LowpassFilter(10000)]), dry)
    dsend = section_curve(lambda s: {"verse": .28, "pre": .38, "chorus": .34, "post": .5, "bridge": .42,
                                     "intro": .42, "outro": .5}[s["kind"]])
    rsend = section_curve(lambda s: {"verse": .16, "pre": .2, "chorus": .2, "post": .3, "bridge": .28,
                                     "intro": .3, "outro": .4}[s["kind"]])
    out = stereo_send_fx(dry, dsend, rsend, 3 * S16, .42, 6, dict(room_size=.7, damping=.5, width=1.0),
                         echo_lp=5200, echo_hp=450)
    return out * ARP_GAIN


# ====================================================================== main
def write(name, y, only):
    y = np.asarray(y, np.float32)
    assert y.shape == (NT, 2), y.shape
    path = (WORK / f"b3_{name}.wav") if only else (STEMS / f"{name}.wav")
    path.parent.mkdir(parents=True, exist_ok=True)
    wavfile.write(str(path), SR, y)
    pk = float(np.max(np.abs(y)))
    print(f"wrote {path}  peak {pk:.3f}  rms {20 * np.log10(rms(y) + 1e-12):.1f} dBFS", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="", help="comma separated section names")
    ap.add_argument("--parts", default="bass,lead,arp")
    a = ap.parse_args()
    sel = {x for x in a.only.split(",") if x}
    parts = set(a.parts.split(","))
    only = bool(sel)
    kt = kick_times()
    print("kick_times.npy:", "found (%d hits)" % len(kt) if kt is not None else "missing -> assumed kick pattern", flush=True)
    if "bass" in parts:
        t = time.time()
        write("bass_pick", render_bass(sel, kt), only)
        print("  bass %.1fs" % (time.time() - t), flush=True)
    if "lead" in parts:
        t = time.time()
        write("lead", render_lead(sel), only)
        print("  lead %.1fs" % (time.time() - t), flush=True)
    if "arp" in parts:
        t = time.time()
        write("arp", render_arp(sel), only)
        print("  arp %.1fs" % (time.time() - t), flush=True)


if __name__ == "__main__":
    main()
