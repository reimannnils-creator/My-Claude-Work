"""Backing track: synthwave-pop from numpy synths and synthesized drums, arranged per song section."""
import sys
import wave
from pathlib import Path

import numpy as np
from pedalboard import Pedalboard, Reverb
from scipy.signal import butter, fftconvolve, sosfilt

sys.path.insert(0, str(Path(__file__).parent))
import melody
from lyrics import BPM

SR = 44100
BEAT = 60 / BPM
S16 = BEAT / 4
BAR = BEAT * 4
TAIL = 4.0
rng = np.random.default_rng(11)


def mtof(m):
    return 440.0 * 2 ** ((np.asarray(m, float) - 69) / 12)


_sos = {}


def _filt(kind, fc, order):
    key = (kind, round(fc), order)
    if key not in _sos:
        _sos[key] = butter(order, min(fc, SR / 2 - 200) / (SR / 2), kind, output="sos")
    return _sos[key]


def lp(x, fc, order=2):
    return sosfilt(_filt("low", fc, order), x, axis=0)


def hp(x, fc, order=2):
    return sosfilt(_filt("high", fc, order), x, axis=0)


def bp(x, lo, hi):
    return hp(lp(x, hi), lo)


def adsr(n, gate, a=.005, d=.1, s=.7, r=.1):
    t = np.arange(n)
    A = max(1, int(a * SR))
    dec = s + (1 - s) * np.exp(-np.maximum(t - A, 0) / max(1, d * SR / 3))
    e = np.where(t < A, t / A, dec)
    e = e * np.where(t >= gate, np.exp(-(t - gate) / max(1, r * SR / 4)), 1.0)
    k = min(n, int(.004 * SR))
    e[-k:] *= np.linspace(1, 0, k)
    return e


def saw(freq, n, phase0=0.0):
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


def supersaw(f, n, detunes=(-14, -7, 0, 7, 14)):
    left, right = np.zeros(n), np.zeros(n)
    k = len(detunes)
    for i, c in enumerate(detunes):
        v = saw(f * 2 ** (c / 1200), n, rng.random())
        pan = i / (k - 1)
        left += v * np.sqrt(1 - pan)
        right += v * np.sqrt(pan)
    return np.stack([left, right], 1) / np.sqrt(k)


def put(bus, x, t, gain=1.0, pan=0.5):
    i = int(round(t * SR))
    if i >= len(bus) or i + len(x) <= 0:
        return
    if i < 0:
        x, i = x[-i:], 0
    n = min(len(x), len(bus) - i)
    x = x[:n]
    if x.ndim == 1:
        l, r = np.cos(pan * np.pi / 2) * 1.4142, np.sin(pan * np.pi / 2) * 1.4142
        bus[i:i + n, 0] += (x * gain * l).astype(np.float32)
        bus[i:i + n, 1] += (x * gain * r).astype(np.float32)
    else:
        bus[i:i + n] += (x * gain).astype(np.float32)


# ---------------------------------------------------------------- drums
def make_kick():
    n = int(.5 * SR)
    t = np.arange(n) / SR
    f = 48 + 120 * np.exp(-t / .03)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .17)
    click = hp(rng.normal(size=n), 2500) * np.exp(-t / .004) * .25
    return np.tanh(2.2 * (body + click)) * .9


def make_snare():
    n = int(.45 * SR)
    t = np.arange(n) / SR
    noise = bp(rng.normal(size=n), 1100, 9000) * np.exp(-t / .12)
    tone = np.sin(2 * np.pi * 185 * t) * np.exp(-t / .06) + .5 * np.sin(2 * np.pi * 330 * t) * np.exp(-t / .04)
    y = .85 * noise + .75 * tone
    m = int(.2 * SR)
    ir = rng.normal(size=m) * np.exp(-np.arange(m) / SR / .06)
    wet = fftconvolve(y, ir)[:n]
    y = y + .35 * wet * np.abs(y).max() / np.abs(wet).max()
    return y / np.abs(y).max() * .9


def make_clap():
    n = int(.35 * SR)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for off in (0, .011, .022, .034):
        i = int(off * SR)
        y[i:] += bp(rng.normal(size=n - i), 900, 2800) * np.exp(-np.arange(n - i) / SR / .012)
    y += bp(rng.normal(size=n), 1000, 2500) * np.exp(-t / .09) * .4 * (t > .034)
    return y / np.abs(y).max() * .8


def make_hat(open_=False):
    n = int((.3 if open_ else .08) * SR)
    t = np.arange(n) / SR
    y = hp(rng.normal(size=n), 7000) * np.exp(-t / (.09 if open_ else .018))
    return y / np.abs(y).max() * .6


def make_tom(f):
    n = int(.5 * SR)
    t = np.arange(n) / SR
    fr = f * (1 + .6 * np.exp(-t / .05))
    return np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-t / .2) * .8


def make_crash():
    n = int(2.6 * SR)
    t = np.arange(n) / SR
    y = hp(rng.normal(size=n), 4000) * np.exp(-t / .8)
    return y / np.abs(y).max() * .5


def make_shaker():
    n = int(.06 * SR)
    t = np.arange(n) / SR
    y = bp(rng.normal(size=n), 5000, 12000) * np.exp(-t / .02)
    return y / np.abs(y).max() * .5


def make_tick():
    n = int(.012 * SR)
    t = np.arange(n) / SR
    y = bp(rng.normal(size=n), 2200, 7000) * np.exp(-t / .003)
    return y / np.abs(y).max() * .6


def make_riser(dur):
    n = int(dur * SR)
    t = np.linspace(0, 1, n)
    noise = rng.normal(size=n)
    bands = [hp(lp(noise, 2000), 200), hp(lp(noise, 6000), 1500), hp(noise, 5000)]
    env = [np.clip(1 - np.abs(t - c) / .55, 0, 1) for c in (.2, .55, .9)]
    y = sum(b * e for b, e in zip(bands, env)) * t ** 2.2
    f = 180 * 2 ** (t * 5.5)
    sweep = np.sin(2 * np.pi * np.cumsum(f) / SR) * t ** 1.8 * .35
    y = y * .5 + sweep
    return y / np.abs(y).max() * .7


def make_boom():
    n = int(1.1 * SR)
    t = np.arange(n) / SR
    f = 32 + 90 * np.exp(-t / .12)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .45) * .9


# ---------------------------------------------------------------- melodic voices
def pluck(f, dur, bright=3500, decay=.16):
    n = int((dur + .35) * SR)
    t = np.arange(n) / SR
    y = saw(f, n, rng.random()) + saw(f * 1.004, n, rng.random())
    fe = np.exp(-t / .10)
    y = lp(y, bright) * fe + lp(y, 900) * (1 - fe)
    return y * np.exp(-t / decay) * (1 - np.exp(-t / .002)) * .5


def bell(f, dur=1.2):
    n = int((dur + .6) * SR)
    t = np.arange(n) / SR
    mod = np.sin(2 * np.pi * f * 3.5 * t) * np.exp(-t / .25) * 2.0
    return np.sin(2 * np.pi * f * t + mod) * np.exp(-t / .6) * (1 - np.exp(-t / .003)) * .5


def bass_note(f, dur):
    n = int((dur + .12) * SR)
    t = np.arange(n) / SR
    y = lp(saw(f, n) * .5 + saw(f * 1.003, n) * .4, 380)
    y = (y * .7 + np.sin(2 * np.pi * f * t) * .9) * adsr(n, int(dur * SR), a=.004, d=.2, s=.75, r=.08)
    return np.tanh(1.3 * y) * .8


def lead_note(f, dur):
    n = int((dur + .15) * SR)
    t = np.arange(n) / SR
    vib = 1 + .004 * np.sin(2 * np.pi * 5.5 * t) * np.clip((t - .15) / .3, 0, 1)
    y = saw(f * vib, n) + saw(f * vib * 1.006, n) * .7
    y = lp(y, 3800) * adsr(n, int(dur * SR), a=.006, d=.15, s=.6, r=.1)
    return y * .5


def stab(notes, dur=.2):
    n = int((dur + .25) * SR)
    y = sum(supersaw(mtof(m), n) for m in notes)
    y = lp(y, 4200) * adsr(n, int(dur * SR), a=.004, d=.08, s=.2, r=.12)[:, None]
    return y * .35


def blink(f=1175.0):
    n = int(.14 * SR)
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * f * t) * np.exp(-t / .035) * .5


# ---------------------------------------------------------------- arrangement
VERSE = dict(pad=.5, bass="verse", kick="verse", snare="backbeat", hats="eighth", arp=.3, duck=.4)
PRE = dict(pad=.65, bass="eighth", kick="four_soft", snare="build", hats="eighth", arp=.5, duck=.5, riser_last=True)
CHORUS = dict(pad=.8, bass="chorus", kick="four", snare="backbeat", clap=True, hats="open16", arp=.55, stabs=.5,
              duck=.65, crash_first=True, fill_last=True)
SEC = {
    "intro_inst": dict(pad=.4, bell=.7, blink=True, typing=True),
    "intro": dict(pad=.5, bell=.5, kick="heart", bass="sub", duck=0),
    "build": dict(pad=.65, bass="eighth", kick="four_soft", snare="roll", arp=.35, riser=True, duck=.4, rev_crash=True),
    "verse1": VERSE,
    "pre1": PRE,
    "chorus1": CHORUS,
    "interlude": dict(CHORUS, lead="hook", fill_last=False),
    "verse2": dict(VERSE, arp=.4, clap=True, shaker=True, pad=.55),
    "pre2": dict(PRE, arp=.6, clap=True),
    "chorus2": dict(CHORUS, lead="double", shaker=True),
    "verse3": dict(VERSE, arp=.45),
    "bridge": dict(pad=.65, bass="half", kick="half", snare="half", hats="eighth", bell=.5, duck=.3),
    "breakdown": dict(pad=.5, bass="sub", kick="heart", hats="tick", riser_last=True, duck=0),
    "build2": dict(pad=.8, bass="eighth", kick="four", snare="roll", arp=.5, riser=True, duck=.6, rev_crash=True),
    "chorus3": dict(CHORUS, pad=.85, bass="chorus_oct", lead="double", shaker=True, stabs=.7, arp=.65, boom=True),
    "outro": dict(pad=.5, bass="sub", arp=.3, bell=.5, duck=0),
    "outro_inst": dict(pad=.45, bell=.7, blink=True),
}


def adjust(cfg, sec, k, n):
    cfg = dict(cfg)
    if sec == "verse3" and k < 4:
        cfg.update(kick="heart", snare=None, hats=None, bass="sub", arp=.3, clap=False, shaker=False, duck=0)
    if sec == "bridge" and k >= 4:
        cfg.update(hats="open16", arp=.4, fill_last=(k == n - 1), riser_last=(k == n - 1))
    if sec == "outro" and k >= 4:
        cfg.update(bass=None, arp=0, kick=None, pad=.4)
    if sec in ("verse1", "verse2", "verse3", "bridge") and k == n - 1:
        cfg["fill_last"] = True
    if sec == "chorus3":
        cfg["crash_first"] = (k == 0)
    return cfg


KICK = {"heart": [(0, .7)], "verse": [(0, 1), (6, .7), (8, 1), (11, .5)], "four": [(0, 1), (4, 1), (8, 1), (12, 1)],
        "four_soft": [(0, .8), (4, .7), (8, .8), (12, .7)], "half": [(0, 1), (10, .8)]}
BASS = {"sub": [(0, 0, 16)],
        "eighth": [(s, 12 if s in (6, 14) else 0, 2) for s in range(0, 16, 2)],
        "verse": [(0, 0, 3), (3, 0, 3), (6, 0, 2), (8, 0, 3), (11, 7, 3), (14, 0, 2)],
        "chorus": [(0, 0, 2), (2, 0, 2), (4, 12, 2), (6, 0, 2), (8, 0, 2), (10, 0, 2), (12, 12, 2), (14, 7, 2)],
        "half": [(0, 0, 8), (8, 0, 6), (14, 7, 2)]}
BASS["chorus_oct"] = BASS["chorus"]
ARP_SEQ = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0, 1, 2, 3, 4, 5]


def build():
    tl = melody.timeline()
    N = int((len(tl) * BAR + TAIL) * SR)
    names = ("kick", "snare", "hats", "perc", "bass", "pad", "arp", "stab", "lead", "fx")
    B = {k: np.zeros((N, 2), np.float32) for k in names}
    kick_s, snare_s, clap_s = make_kick(), make_snare(), make_clap()
    hat_c, hat_o, crash = make_hat(), make_hat(True), make_crash()
    shaker, tick = make_shaker(), make_tick()
    toms = [make_tom(f) for f in (230, 190, 150, 115)]
    kick_hits, bell_n = [], 0
    for b in tl:
        sec, k, n, ch, sh = b["section"], b["k"], b["n"], b["chord"], b["shift"]
        c = adjust(SEC[sec], sec, k, n)
        t0 = b["bar"] * BAR
        notes = melody.chord_notes(ch, sh)
        root = melody.chord_root_midi(ch, sh)
        last = k == n - 1

        if c.get("pad"):
            voices = notes + ([notes[0] + 12] if c["pad"] > .6 else [])
            ns = int((BAR + .6) * SR)
            sig = sum(supersaw(mtof(m), ns) for m in voices) / np.sqrt(len(voices))
            sig = sig * adsr(ns, int((BAR + .05) * SR), a=.22, d=.5, s=.85, r=.5)[:, None]
            put(B["pad"], sig, t0 - .04, c["pad"] * .6)

        if c.get("bass"):
            for step, iv, ln in BASS[c["bass"]]:
                f = mtof(root + iv)
                put(B["bass"], bass_note(f, ln * S16 * .92), t0 + step * S16, c.get("bass_gain", 1.0), .5)
                if c["bass"] == "chorus_oct" and iv == 0:
                    put(B["bass"], bass_note(f * 2, ln * S16 * .8), t0 + step * S16, .3, .5)

        if c.get("kick"):
            for step, v in KICK[c["kick"]]:
                put(B["kick"], kick_s, t0 + step * S16, v, .5)
                if c.get("duck"):
                    kick_hits.append((t0 + step * S16, c["duck"] * v))

        sn = c.get("snare")
        if sn == "backbeat" or (sn == "build" and not last) or (sn == "build" and last):
            for step in (4, 12):
                put(B["snare"], snare_s, t0 + step * S16, .9, .5)
            if sn == "build" and last:
                for i, step in enumerate(range(8, 16)):
                    put(B["snare"], snare_s, t0 + step * S16, .25 + .06 * i, .5)
        elif sn == "half":
            put(B["snare"], snare_s, t0 + 8 * S16, .95, .5)
        elif sn == "roll":
            steps = range(0, 16, 2) if k == 0 else range(16)
            tot = len(list(steps))
            for i, step in enumerate(steps):
                put(B["snare"], snare_s, t0 + step * S16, (.25 + .7 * (i / tot)) * (1 if k else .8), .5)
        if c.get("clap") and sn in ("backbeat", "build"):
            for step in (4, 12):
                put(B["snare"], clap_s, t0 + step * S16, .55, .5)

        hs = c.get("hats")
        if hs == "eighth":
            for i, step in enumerate(range(0, 16, 2)):
                put(B["hats"], hat_c, t0 + step * S16, (1.0 if i % 2 == 0 else .55) * .7, .55)
        elif hs == "open16":
            for step in range(16):
                if step in (2, 6, 10, 14):
                    put(B["hats"], hat_o, t0 + step * S16, .55, .6)
                else:
                    put(B["hats"], hat_c, t0 + step * S16, (.8, .35, .55, .35)[step % 4] * .7, .45 + .1 * (step % 3))
        elif hs == "tick":
            for step in (0, 8):
                put(B["hats"], hat_c, t0 + step * S16, .35, .5)
        if c.get("shaker"):
            for step in range(16):
                put(B["perc"], shaker, t0 + step * S16, (.7 if step % 4 == 0 else .35), .3 + .4 * (step % 2))
        if c.get("fill_last") and last:
            for i, step in enumerate((10, 11, 12, 13, 14, 15)):
                put(B["perc"], toms[min(3, i * 4 // 6)], t0 + step * S16, .75, .25 + .1 * i)
        if c.get("crash_first") and k == 0:
            put(B["fx"], crash, t0, .8, .5)
            if c.get("boom"):
                put(B["fx"], make_boom(), t0, .9, .5)
        if c.get("riser") and k == 0:
            put(B["fx"], make_riser(n * BAR), t0, .7, .5)
        if c.get("riser_last") and last:
            put(B["fx"], make_riser(BAR), t0, .6, .5)
        if c.get("rev_crash") and last:
            rc = crash[::-1]
            put(B["fx"], rc, t0 + BAR - len(rc) / SR, .6, .5)

        if c.get("arp"):
            base = [m + 12 for m in notes]
            ext = base + [m + 12 for m in base]
            for step in range(16):
                m = ext[ARP_SEQ[step]]
                put(B["arp"], pluck(float(mtof(m)), .11), t0 + step * S16, c["arp"] * (1.0 if step % 4 == 0 else .7),
                    .3 + .4 * (step % 2))
        if c.get("stabs"):
            for step in (0, 6, 10):
                put(B["stab"], stab([m + 12 for m in notes]), t0 + step * S16, c["stabs"], .5)

        lead = c.get("lead")
        if lead and sec in ("interlude", "chorus2", "chorus3"):
            idx = k if sec != "interlude" else k
            shape, final = melody.SHAPES["chorus"][idx % 8]
            for slot in range(8):
                m = (final if slot == 7 else shape[slot]) + sh + (0 if lead == "hook" else 12)
                put(B["lead"], lead_note(float(mtof(m)), melody.SLOT * .85), t0 + slot * melody.SLOT,
                    .75 if lead == "hook" else .2, .5 + .15 * (-1) ** slot)

        if c.get("bell"):
            ext = [m + 24 for m in notes] + [notes[1] + 24]
            for i in range(4):
                put(B["arp"], bell(float(mtof(ext[[0, 1, 2, 1][i]]))), t0 + i * BEAT, c["bell"] * .8, .35 + .3 * (i % 2))
        if c.get("blink"):
            for beat in (0, 2):
                put(B["fx"], blink(), t0 + beat * BEAT, .5, .5)
        if c.get("typing"):
            for _ in range(7):
                put(B["perc"], tick, t0 + rng.integers(0, 16) * S16 + rng.uniform(0, .02), rng.uniform(.25, .6), rng.uniform(.2, .8))
            if last:
                put(B["perc"], kick_s, t0 + 14 * S16, .35, .5)
                put(B["perc"], tick, t0 + 14 * S16, .9, .5)

    # sidechain pump on everything that should breathe with the kick
    env = np.ones(N, np.float32)
    tt = np.arange(int(.42 * SR)) / SR
    for t, depth in kick_hits:
        i = int(t * SR)
        seg = (1 - depth * np.exp(-tt / .11)).astype(np.float32)
        m = min(len(seg), N - i)
        if m > 0:
            env[i:i + m] = np.minimum(env[i:i + m], seg[:m])
    for name, amount in (("pad", 1.0), ("arp", .8), ("stab", 1.0), ("bass", .7), ("lead", .5)):
        B[name] *= (1 - amount * (1 - env))[:, None]

    def rev(x, room, wet):
        board = Pedalboard([Reverb(room_size=room, damping=.5, wet_level=wet, dry_level=1 - wet * .3, width=1.0)])
        return board(np.ascontiguousarray(x.T.astype(np.float32)), SR).T

    B["pad"] = rev(hp(lp(B["pad"], 3400), 140), .85, .30)
    arp = B["arp"].copy()
    a, b2 = int(3 * S16 * SR), int(6 * S16 * SR)
    arp[a:, 1] += B["arp"][:-a, 0] * .4
    arp[b2:, 0] += B["arp"][:-b2, 1] * .3
    B["arp"] = rev(hp(arp, 300), .6, .3)
    B["stab"] = rev(hp(B["stab"], 200), .5, .25)
    B["lead"] = rev(hp(B["lead"], 250), .6, .22)
    B["snare"] = rev(B["snare"], .35, .16)
    B["bass"] = hp(lp(B["bass"], 1800), 28)
    B["hats"] = hp(B["hats"], 300)
    B["perc"] = rev(B["perc"], .4, .12)
    gains = dict(kick=.95, snare=.7, hats=.38, perc=.45, bass=.8, pad=.55, arp=.42, stab=.4, lead=.35, fx=.5)
    mix = sum(B[k] * g for k, g in gains.items())
    return mix, B, env, tl


def write_stereo(path, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


if __name__ == "__main__":
    import os
    work = Path(os.environ.get("SONG_WORK", "/tmp/claude-0/-home-user-My-Claude-Work/5499eaa0-05e3-580c-9777-18ac2159b91f/scratchpad/song"))
    mix, B, env, tl = build()
    peak = float(np.abs(mix).max())
    print(f"length {len(mix) / SR:.1f}s, peak {peak:.2f}, rms {20 * np.log10(np.sqrt(np.mean(mix ** 2))):.1f} dBFS")
    for k, v in B.items():
        print(f"  {k:6s} peak {np.abs(v).max():.2f}")
    write_stereo(work / "out" / "instrumental.wav", mix / max(1.0, peak) * .9)
    print("wrote", work / "out" / "instrumental.wav")
