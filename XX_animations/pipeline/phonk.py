"""Phonk generator (the channel's own music, numpy only - no samples, no licence needed).

Drift-phonk ingredients: pitched cowbell melody (dark minor), distorted 808 bass with glides, hard kick, claps, rolling hi-hats, dark pad, risers + impacts.
The song follows the story: sections = [(t0, t1, kind)] in video seconds; every section gets a whole number of bars (tempo ~140 BPM, stretched a few percent
so that the section ends exactly on time), so that drops, breakdowns and the final hit land on the picture.

kind: "drive"  groove (kick, claps, hats, cowbell, 808)       "full"  as drive + extra kick / open hats / second cowbell layer / harder 808
      "break"  no drums: low-passed cowbell + pad + sub, a riser and a snare roll into the next section
      "outro"  groove that decays into a low-passed tail
"""
import numpy as np

import audio_lib as A

SR = A.SR
G = {"G1": 49.0, "Eb2": 77.78, "F2": 87.31, "D2": 73.42, "Bb1": 58.27, "C2": 65.41}
# cowbell phrases (step 0..15, semitones above G4 = 392 Hz); two variants that alternate every bar
PHRASE_A = [(0, 0), (3, 3), (6, 7), (8, 5), (10, 3), (12, 0), (14, -2)]
PHRASE_B = [(0, 7), (2, 5), (4, 3), (7, 0), (10, 3), (12, 5), (14, 7)]
PHRASE_C = [(0, 12), (3, 10), (6, 7), (8, 10), (11, 7), (13, 5)]
ROOTS = ["G1", "G1", "Eb2", "F2", "G1", "D2", "Eb2", "F2"]       # 8-bar progression (i i VI VII i v VI VII)
KICKS = []                                                          # (video time, strength) of every kick: the picture vibrates on them
ROOT_SEMI = {"G1": 0, "Eb2": 8, "F2": 10, "D2": 7}                    # pad chord roots relative to G
RNG = np.random.default_rng(140)


def _add(buf, x, t):
    i = int(t * SR)
    if i >= len(buf) or i + len(x) <= 0:
        return
    j = max(0, -i)
    n = min(len(x) - j, len(buf) - max(0, i))
    buf[max(0, i): max(0, i) + n] += x[j: j + n]


def kick(vol=1.0, dur=0.45):
    t = np.arange(int(dur * SR)) / SR
    f = 42 + 130 * np.exp(-t * 38)
    ph = np.cumsum(f) / SR * 2 * np.pi
    body = np.sin(ph) * np.exp(-t * 7.5)
    click = np.exp(-t * 400) * np.sin(2 * np.pi * 1800 * t) * 0.35
    return np.tanh((body + click) * 1.8).astype(np.float32) * vol


def clap(vol=1.0):
    out = np.zeros(int(0.32 * SR), dtype=np.float32)
    for k, d in enumerate((0.0, 0.011, 0.023)):
        n = int(0.05 * SR)
        _add(out, (RNG.uniform(-1, 1, n) * np.exp(-np.arange(n) / SR * 90)).astype(np.float32) * 0.8, d)
    n = int(0.28 * SR)
    _add(out, (RNG.uniform(-1, 1, n) * np.exp(-np.arange(n) / SR * 16)).astype(np.float32) * 0.55, 0.03)
    return A.fft_filter(out, 900, 6500) * vol


def hat(open_=False, vol=1.0):
    n = int((0.22 if open_ else 0.045) * SR)
    x = RNG.uniform(-1, 1, n) * np.exp(-np.arange(n) / SR * (14 if open_ else 80))
    return x.astype(np.float32) * vol


def cowbell(freq, dur=0.34, vol=1.0):
    t = np.arange(int(dur * SR)) / SR
    sq = lambda f: np.sign(np.sin(2 * np.pi * f * t))                 # noqa: E731
    x = (sq(freq) + 0.85 * sq(freq * 1.4983) + 0.5 * sq(freq * 2.0)) * np.exp(-t * 11)
    x[: int(0.002 * SR)] *= np.linspace(0, 1, int(0.002 * SR))
    return x.astype(np.float32) * vol


def bass808(freq, dur, glide_to=None, vol=1.0, drive=2.4):
    t = np.arange(int(dur * SR)) / SR
    f = np.full_like(t, freq)
    if glide_to:
        g = np.clip((t - dur * 0.35) / (dur * 0.45), 0, 1) ** 1.5
        f = freq * (glide_to / freq) ** g
    f = f * (1 + 1.2 * np.exp(-t * 45))                                # pitch dive at the start
    ph = np.cumsum(f) / SR * 2 * np.pi
    env = np.exp(-t * 2.2) * np.minimum(1, t / 0.004)
    env[-int(0.02 * SR):] *= np.linspace(1, 0, int(0.02 * SR))
    return np.tanh(np.sin(ph) * env * drive).astype(np.float32) * vol


def pad_chord(root_semi, dur, vol=1.0):
    t = np.arange(int(dur * SR)) / SR
    out = np.zeros_like(t)
    base = 196.0 * 2 ** (root_semi / 12.0)                             # G3 area
    for semi in (0, 3, 7, 12):
        for det in (-0.006, 0.0, 0.007):
            f = base * 2 ** (semi / 12.0) * (1 + det)
            out += 2 * ((t * f) % 1.0) - 1
    env = np.minimum(1, t / 0.4) * np.minimum(1, (dur - t) / 0.5)
    return A.fft_filter((out * env).astype(np.float32), None, 900) * vol * 0.12


def chop(freq, dur=0.22, vol=1.0):
    """dark vocal-like stab: saw stack through two formant bands ('ah'), short envelope"""
    t = np.arange(int(dur * SR)) / SR
    x = np.zeros_like(t)
    for det in (-0.01, 0.0, 0.012):
        x += 2 * ((t * freq * (1 + det)) % 1.0) - 1
    x = A.fft_filter(x.astype(np.float32), 500, 1200) * 1.0 + A.fft_filter(x.astype(np.float32), 1900, 2800) * 0.5
    env = np.minimum(1, t / 0.006) * np.exp(-t * 9)
    return (x * env).astype(np.float32) * vol


def riser(dur, vol=1.0):
    n = int(dur * SR)
    x = RNG.uniform(-1, 1, n).astype(np.float32)
    env = (np.arange(n) / n) ** 2.2
    x = A.fft_filter(x, 500, 9000) * env
    t = np.arange(n) / SR
    sweep = np.sin(2 * np.pi * np.cumsum(150 + 1700 * (t / dur) ** 2) / SR) * env * 0.4
    return (x * 0.7 + sweep).astype(np.float32) * vol


def impact(vol=1.0):
    t = np.arange(int(1.6 * SR)) / SR
    x = np.sin(2 * np.pi * np.cumsum(70 * np.exp(-t * 2.5) + 28) / SR) * np.exp(-t * 2.4)
    n = RNG.uniform(-1, 1, len(t)) * np.exp(-t * 7)
    return np.tanh(x * 2.2 + A.fft_filter(n.astype(np.float32), 150, 5000) * 0.6).astype(np.float32) * vol


def _section(buf, layers, t0, t1, kind, sec_idx, lvl=1.0):
    L = t1 - t0
    n_bars = max(1, int(round(L * 140.0 / 240.0)))
    bar = L / n_bars
    st = bar / 16
    for b in range(n_bars):
        T = t0 + b * bar
        root = ROOTS[b % 8]
        last = b >= n_bars - 2
        phrase = [PHRASE_A, PHRASE_B, PHRASE_A, PHRASE_C][b % 4]
        full = kind in ("full",)
        if kind in ("drive", "full", "outro"):
            ks = [0, 6, 10] + ([14] if b % 2 else []) + ([3] if full and b % 2 == 0 else [])
            for s in ks:
                _add(layers["kick"], kick(1.0), T + s * st)
                KICKS.append((T + s * st, 1.0 if full else 0.7))
            if b % 4 == 3:                                              # drum fill: snare roll in the last half bar
                for k in range(8):
                    _add(layers["clap"], clap(0.3 + 0.6 * k / 7), T + (8 + k) * st)
            for s in (4, 12):
                _add(layers["clap"], clap(0.9), T + s * st)
            for s in range(16):
                v = 0.55 if s % 4 else 0.85
                _add(layers["hat"], hat(False, v * (0.7 + 0.3 * RNG.random())), T + s * st)
                if full and s % 2 == 1:
                    _add(layers["hat"], hat(False, 0.3), T + (s + 0.5) * st)
            if b % 4 == 3:                                              # hi-hat roll before the next phrase
                for k in range(8):
                    _add(layers["hat"], hat(False, 0.35 + 0.08 * k), T + (12 + k * 0.5) * st)
            _add(layers["hat"], hat(True, 0.7), T + 14 * st)
            sub = 0.95 if full else 0.8
            _add(layers["bass"], bass808(G[root], st * 6.5, vol=sub, drive=3.0 if full else 2.3), T)
            nxt = ROOTS[(b + 1) % 8]
            _add(layers["bass"], bass808(G[root] * (2 if G[root] < 60 else 1), st * 5, glide_to=G[nxt] * (2 if G[root] < 60 else 1) * 0.5, vol=0.75), T + 10 * st)
            if full:
                _add(layers["bass"], bass808(G[root], st * 2, vol=0.6), T + 7 * st)
        if kind == "break":
            _add(layers["bass"], bass808(G[root], st * 12, vol=0.55, drive=1.6), T)
            if b % 2 == 0:
                _add(layers["kick"], kick(0.5), T)
        if kind == "break" and b == n_bars - 1:
            for k in range(16):                                         # snare roll into the next section
                _add(layers["clap"], clap(0.25 + 0.55 * k / 15), T + k * st)
        # cowbell melody
        vol = {"drive": 0.55, "full": 0.7, "break": 0.5, "outro": 0.5}[kind] * lvl
        for s, semi in phrase:
            f = 392.0 * 2 ** (semi / 12.0)
            _add(layers["cow"], cowbell(f, 0.3, vol), T + s * st)
            if kind == "full":
                _add(layers["cow2"], cowbell(f * 2, 0.22, vol * 0.35), T + (s + 0.5) * st)
        if kind in ("full", "outro") or (kind == "drive" and b % 2 == 1):  # dark vocal-chop stabs on the off-beats
            for s_, semi in ((2, 0), (5, 3), (9, 7), (13, 3)) if b % 2 == 0 else ((2, 5), (6, 3), (10, 0), (13, -2)):
                _add(layers["chop"], chop(196.0 * 2 ** (semi / 12.0), 0.2, 0.8 if full else 0.5), T + s_ * st)
        # pad
        _add(layers["pad"], pad_chord(ROOT_SEMI[root], bar * 1.02, 1.0), T)
    if kind in ("drive", "full") and sec_idx >= 0:
        _add(layers["fx"], impact(0.9 if kind == "full" else 0.7), t0)


def track(total, sections, seed=140):
    """returns mono float32 music (SR) of `total` seconds; `sections` as described in the module docstring"""
    global RNG
    RNG = np.random.default_rng(seed)
    KICKS.clear()
    n = int((total + 3.0) * SR)
    names = ("kick", "clap", "hat", "bass", "cow", "cow2", "pad", "fx", "chop")
    layers = {k: np.zeros(n, dtype=np.float32) for k in names}
    for idx, (t0, t1, kind) in enumerate(sections):
        _section(None, layers, t0, t1, kind, idx)
        if kind == "break" and idx + 1 < len(sections):                  # riser into the next section
            _add(layers["fx"], riser(min(t1 - t0, 5.0), 0.9), t1 - min(t1 - t0, 5.0))
    # tone shaping per layer
    cow = A.fft_filter(layers["cow"], 450, 4200)
    cow = cow + 0.45 * np.roll(cow, int(0.1071 * SR))                   # dotted-eighth echo
    cow = cow + 0.3 * np.roll(cow, int(0.2142 * SR))
    cow2 = A.fft_filter(layers["cow2"], 900, 7000)
    hat_ = A.fft_filter(layers["hat"], 6000, None)
    bass = layers["bass"]
    kick_ = layers["kick"]
    # sidechain: everything but kick/bass ducks on the kick
    env = np.abs(kick_)
    k = int(0.09 * SR)
    env = np.convolve(env, np.ones(k) / k, mode="same")
    duck = 1.0 - 0.55 * np.clip(env / (env.max() + 1e-9) * 2.2, 0, 1)
    sub = A.fft_filter(bass, None, 90) * 1.0                            # extra sub weight: the 808 under 90 Hz
    chop_ = A.fft_filter(layers["chop"], 400, 3500)
    chop_ = chop_ + 0.5 * np.roll(chop_, int(0.2142 * SR)) + 0.3 * np.roll(chop_, int(0.4284 * SR))        # dub echo: the stabs ring out into the room
    padl = layers["pad"] + 0.4 * np.roll(layers["pad"], int(0.35 * SR)) + 0.25 * np.roll(layers["pad"], int(0.7 * SR))
    mix = kick_ * 0.7 + layers["clap"] * 0.7 + hat_ * 1.2 + bass * 0.55 + sub * 0.55 + (cow * 1.7 + cow2 * 1.1 + chop_ * 1.2 + padl * 0.9) * duck + layers["fx"] * 0.6
    mix = mix / (np.percentile(np.abs(mix), 99.5) + 1e-9) * 0.9          # soft limiter: no flat clipping
    mix = np.tanh(mix * 1.25) / np.tanh(1.25)
    return mix[: int(total * SR)].astype(np.float32)
