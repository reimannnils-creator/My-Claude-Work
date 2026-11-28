#!/usr/bin/env python3
"""better/vok Klangbibliothek: alle Effekte werden hier synthetisch erzeugt (keine fremden Samples).
Ausgabe: BetterVok/Resources/Sounds/<name>.wav (44,1 kHz, 16 Bit, Stereo) + Messwerte (Spitze, Lautheit, Dauer).
Aufruf: python3 tools/sound/make_sounds.py [ausgabeordner]
Bausteine: Glocken-/Marimba-Teiltöne, Zupfsaite (Karplus-Strong), gefiltertes Rauschen, Hall aus erzeugter Impulsantwort.
"""
import sys, os, json
import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 44100
rng = np.random.default_rng(7)          # fester Zufall: jeder Lauf ergibt dieselben Dateien

def t_axis(d): return np.arange(int(SR * d)) / SR
def note(n): return 440.0 * 2 ** ((n - 69) / 12)    # MIDI-Nummer -> Hz
def env_ad(d, a=0.004, decay=0.25):
    t = t_axis(d); e = np.exp(-t / max(1e-4, decay)); att = np.clip(t / max(a, 1e-5), 0, 1); return e * att
def fade(x, ms=12):
    n = int(SR * ms / 1000); 
    if n and len(x) > n: x[-n:] *= np.linspace(1, 0, n) ** 2
    return x
def place(buf, x, at):
    i = int(at * SR); j = min(len(buf), i + len(x)); buf[i:j] += x[: j - i]; return buf
def lp(x, fc, order=2):
    b, a = signal.butter(order, min(0.99, fc / (SR / 2)), 'low'); return signal.lfilter(b, a, x)
def hp(x, fc, order=2):
    b, a = signal.butter(order, min(0.99, fc / (SR / 2)), 'high'); return signal.lfilter(b, a, x)
def bp(x, lo, hi, order=2):
    b, a = signal.butter(order, [lo / (SR / 2), min(0.99, hi / (SR / 2))], 'band'); return signal.lfilter(b, a, x)

# ---------------------------------------------------------------- Klangfarben
def bell(f, d=1.2, bright=1.0, decay=0.6):
    """Glockenspiel/Celesta: leicht unharmonische Teiltöne, hohe klingen schneller ab."""
    t = t_axis(d); out = np.zeros_like(t)
    for ratio, amp, dk in ((1, 1, 1), (2.0, .35 * bright, .55), (2.76, .28 * bright, .4), (5.40, .12 * bright, .22), (8.93, .05 * bright, .12)):
        out += amp * np.sin(2 * np.pi * f * ratio * t + rng.uniform(0, 6.28)) * np.exp(-t / (decay * dk))
    click = np.exp(-t / 0.0015) * rng.normal(0, 1, len(t)) * .08
    return (out + hp(click, 3000)) * np.clip(t / 0.002, 0, 1)

def marimba(f, d=0.6):
    t = t_axis(d); out = np.zeros_like(t)
    for ratio, amp, dk in ((1, 1, .32), (3.93, .35, .08), (9.2, .12, .03)):
        out += amp * np.sin(2 * np.pi * f * ratio * t) * np.exp(-t / dk)
    mallet = hp(rng.normal(0, 1, len(t)) * np.exp(-t / .002), 1500) * .15
    return (out + mallet) * np.clip(t / 0.0015, 0, 1)

def pluck(f, d=0.6, damp=0.996, bright=0.5):
    """Karplus-Strong-Saite."""
    n = int(SR * d); N = max(2, int(SR / f)); buf = rng.uniform(-1, 1, N); buf = lp(buf, 2000 + 6000 * bright)
    out = np.zeros(n); idx = 0
    for i in range(n):
        out[i] = buf[idx]; nxt = (idx + 1) % N; buf[idx] = damp * 0.5 * (buf[idx] + buf[nxt]); idx = nxt
    return out

def blip(f0, f1, d, wave='sine', curve=2.0):
    t = t_axis(d); k = (t / d) ** curve; f = f0 + (f1 - f0) * k
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) if wave == 'sine' else signal.sawtooth(ph, 0.5)
    return x

def noise(d): return rng.normal(0, 1, int(SR * d))

def pad(freqs, d, cutoff=2400, a=0.05, r=0.5):
    t = t_axis(d); out = np.zeros_like(t)
    for f in freqs:
        for det in (-0.12, 0.0, 0.11):
            out += signal.sawtooth(2 * np.pi * f * 2 ** (det / 12) * t + rng.uniform(0, 6.28)) / 3
    out = lp(out / len(freqs), cutoff)
    e = np.clip(t / a, 0, 1) * np.clip((d - t) / r, 0, 1)
    return out * e

# ---------------------------------------------------------------- Hall
def make_ir(length=1.1, predelay=0.012, damp=4500):
    t = t_axis(length); ir = np.zeros((len(t), 2))
    for c in range(2):
        n = rng.normal(0, 1, len(t)) * np.exp(-t / (length / 5.5))
        n = lp(n, damp) ; ir[:, c] = n
    pd = int(SR * predelay); ir = np.vstack([np.zeros((pd, 2)), ir])
    return ir / np.sqrt(np.sum(ir ** 2) / 2)

IR_SMALL = make_ir(0.6, 0.008, 6000)
IR_ROOM = make_ir(1.3, 0.014, 4200)

def stereo(x, width=0.0, pan=0.0):
    l = x * (1 - max(0, pan)); r = x * (1 + min(0, pan))
    if width:
        d = int(SR * 0.006 * width); r = np.concatenate([np.zeros(d), r])[: len(x)]
    return np.stack([l, r], 1)

def reverb(st, ir, wet=0.18):
    out = np.zeros((len(st) + len(ir) - 1, 2))
    for c in range(2):
        out[:, c] = signal.fftconvolve(st[:, c], ir[:, c])
    dry = np.zeros_like(out); dry[: len(st)] = st
    return dry * (1 - wet * 0.5) + out * wet

def finish(st, target_lufs=-14.0, tail_db=-60):
    """Stille am Ende abschneiden, Gleichanteil entfernen, ausblenden, auf Ziel-Lautheit bringen (Spitze höchstens -1 dBFS)."""
    import pyloudnorm as pyln
    for c in range(st.shape[1]): st[:, c] = hp(st[:, c], 25)
    mag = np.max(np.abs(st), 1); thr = np.max(mag) * 10 ** (tail_db / 20)
    last = np.nonzero(mag > thr)[0]; end = (last[-1] + int(SR * 0.02)) if len(last) else len(st)
    st = st[: min(len(st), end)].copy()
    n = min(len(st) // 4, int(SR * 0.04)); st[-n:] *= np.linspace(1, 0, n)[:, None] ** 2
    st[: 32] *= np.linspace(0, 1, 32)[:, None]
    st = st / (np.max(np.abs(st)) + 1e-9) * 0.5
    try:
        lufs = pyln.Meter(SR, block_size=min(0.4, len(st) / SR * 0.9)).integrated_loudness(st)
        st = st * 10 ** ((target_lufs - lufs) / 20)
    except Exception:
        pass
    pk = np.max(np.abs(st)); lim = 10 ** (-1 / 20)
    if pk > lim:                       # weich begrenzen statt hart abschneiden
        st = lim * np.tanh(st / lim) if pk > lim * 1.6 else st / pk * lim
    return st

def mixdown(parts, d):
    buf = np.zeros(int(SR * d))
    for x, at, g in parts:
        x = np.array(x, dtype=float)
        n = min(len(x) // 3, int(SR * 0.012))          # jedes Teilstück weich enden lassen (keine Knackser)
        if n > 1: x[-n:] *= np.linspace(1, 0, n) ** 2
        place(buf, x * g, at)
    return buf

# ---------------------------------------------------------------- Effekte
def s_correct():
    # zwei helle Töne aufwärts (große Terz -> Quinte), dazu ein Funkeln
    a = bell(note(88), 0.9, 0.9, 0.5) ; b = bell(note(95), 1.0, 0.9, 0.55)
    sp = bell(note(103), 0.4, 0.4, 0.12)
    m = mixdown([(marimba(note(76), .3), 0, .35), (a, 0, .55), (b, .085, .7), (sp, .13, .18)], 1.1)
    return finish(reverb(stereo(m, .6), IR_SMALL, .22), -14)


def s_wrong():
    # weicher, tiefer Doppel-Plopp abwärts (kein Brummen)
    a = marimba(note(55), .35); b = marimba(note(50), .45)
    thud = lp(noise(.12) * np.exp(-t_axis(.12) / .018), 400) * .6
    m = mixdown([(a, 0, .7), (b, .11, .8), (thud, 0, .5)], .7)
    return finish(reverb(stereo(m, .3), IR_SMALL, .12), -16)


def s_tap():
    x = blip(1400, 900, .045) * env_ad(.045, .0008, .012)
    c = hp(noise(.02) * np.exp(-t_axis(.02) / .002), 2500) * .3
    return finish(stereo(mixdown([(x, 0, .8), (c, 0, 1)], .06)), -22)


def s_select():
    x = mixdown([(marimba(note(84), .18), 0, .8), (blip(900, 1200, .06) * env_ad(.06, .001, .015), 0, .3)], .2)
    return finish(reverb(stereo(x), IR_SMALL, .1), -20)


def s_pop():
    t = t_axis(.12); x = blip(500, 1600, .12, curve=.5) * np.exp(-t / .03)
    return finish(reverb(stereo(x), IR_SMALL, .1), -20)


def s_combo():
    seq = [76, 81, 84, 88, 93]
    parts = [(bell(note(n), .9, .8, .45), i * .07, .55 + i * .06) for i, n in enumerate(seq)]
    parts.append((bell(note(100), .7, .3, .2), .36, .25))
    sw = bp(noise(.6), 3000, 9000) * np.linspace(0, 1, int(SR * .6)) ** 2 * .12
    parts.append((sw, 0, 1))
    return finish(reverb(stereo(mixdown(parts, 1.5), .7), IR_ROOM, .25), -13)


def s_lightning():
    d = 1.6; t = t_axis(d)
    crack = hp(noise(d), 1800) * np.exp(-t / .045)
    crackle = np.zeros_like(t)
    for at in (0.0, .03, .07, .12, .2):
        crackle = place(crackle, hp(noise(.05), 2500) * np.exp(-t_axis(.05) / .008), at)
    zap = blip(2400, 300, .25, 'saw', .6) * np.exp(-t_axis(.25) / .08) * .35
    rumble = lp(noise(d), 160, 3) * (np.clip(t / .08, 0, 1) * np.exp(-t / .6)) * 6.0
    boom = lp(noise(.5), 700) * np.exp(-t_axis(.5) / .09) * 2.0
    m = mixdown([(crack, 0, .7), (crackle, 0, .5), (zap, 0, 1), (boom, .005, 1), (rumble, .02, 1)], d)
    return finish(reverb(stereo(m, 1), IR_ROOM, .3), -13)


def s_chest():
    d = 1.9
    thump = lp(noise(.2) * np.exp(-t_axis(.2) / .03), 300) * 1.2
    creak = blip(220, 330, .25, 'saw') * env_ad(.25, .02, .08) * .12
    parts = [(thump, 0, 1), (creak, 0, 1)]
    for i, n in enumerate([79, 83, 86, 91, 95, 98]):
        parts.append((bell(note(n), .8, .5, .3), .12 + i * .045, .32))
    chord = sum(bell(note(n), 1.5, .7, .7) for n in (84, 88, 91)) / 3
    parts.append((chord, .42, .9))
    parts.append((pad([note(60), note(64), note(67)], 1.2, 1800, .2, .6), .35, .25))
    return finish(reverb(stereo(mixdown(parts, d), .8), IR_ROOM, .3), -13)


def s_levelup():
    d = 2.2; parts = []
    for i, n in enumerate([72, 76, 79, 84]):
        parts.append((bell(note(n + 12), 1.1, .8, .45), i * .1, .5))
        parts.append((pluck(note(n), .6, .995, .6), i * .1, .4))
    final = sum(bell(note(n), 1.6, .8, .8) for n in (84, 88, 91, 96)) / 3
    parts.append((final, .42, 1.0))
    parts.append((pad([note(48), note(55), note(64)], 1.6, 1600, .15, .8), .4, .35))
    parts.append((lp(noise(.25) * np.exp(-t_axis(.25) / .04), 200) * 1.5, .42, .8))
    sp = [(bell(note(100 + (i % 3) * 2), .35, .3, .12), .5 + i * .06, .12) for i in range(6)]
    return finish(reverb(stereo(mixdown(parts + sp, d), .8), IR_ROOM, .28), -13)


def s_win():
    d = 1.6; parts = []
    for i, n in enumerate([76, 79, 84, 88]):
        parts.append((marimba(note(n), .5), i * .075, .55))
    chord = sum(bell(note(n), 1.2, .7, .6) for n in (88, 91, 96)) / 3
    parts.append((chord, .3, .8))
    return finish(reverb(stereo(mixdown(parts, d), .7), IR_ROOM, .25), -14)


def s_lose():
    d = 1.4; parts = []
    for i, n in enumerate([67, 63, 60]):
        parts.append((pluck(note(n), .8, .993, .35), i * .16, .7))
    parts.append((pad([note(48), note(51), note(55)], 1.0, 900, .2, .6), .3, .3))
    return finish(reverb(stereo(mixdown(parts, d), .5), IR_ROOM, .22), -17)


def s_heart():
    d = .7; t = t_axis(.25)
    thud = lp(noise(.25) * np.exp(-t / .03), 220) * 1.4 + np.sin(2 * np.pi * 70 * t) * np.exp(-t / .07)
    b = blip(700, 380, .22) * env_ad(.22, .003, .08) * .5
    return finish(reverb(stereo(mixdown([(thud, 0, 1), (b, .06, 1)], d)), IR_SMALL, .15), -17)


def s_streak():
    d = 2.0; t = t_axis(1.0)
    whoosh = bp(noise(1.0), 300, 5000) * np.sin(np.pi * np.clip(t / 1.0, 0, 1)) ** 2
    whoosh = lp(whoosh, 1800) * .9
    roar = lp(noise(1.4), 500) * np.clip(t_axis(1.4) / .5, 0, 1) * np.exp(-t_axis(1.4) / .7) * .8
    chord = sum(bell(note(n), 1.5, .6, .8) for n in (76, 80, 83, 88)) / 3
    return finish(reverb(stereo(mixdown([(whoosh, 0, 1), (roar, .35, 1), (chord, .55, .9),
                                         (pad([note(52), note(59), note(64)], 1.3, 1500, .3, .7), .55, .3)], d), .8), IR_ROOM, .3), -13)

def s_boost():
    d = 1.6; parts = []
    sweep = blip(300, 1800, 1.0, 'saw', 1.4) ; sweep = lp(sweep, 2500) * np.sin(np.pi * np.clip(t_axis(1.0), 0, 1)) * .25
    parts.append((sweep, 0, 1))
    for i in range(9):
        parts.append((bell(note(84 + [0, 4, 7, 11, 12, 16, 19, 23, 24][i]), .5, .4, .2), .08 + i * .07, .28))
    parts.append((sum(bell(note(n), 1.2, .6, .6) for n in (96, 100, 103)) / 3, .75, .7))
    return finish(reverb(stereo(mixdown(parts, d), .9), IR_ROOM, .32), -14)


def s_pilz():
    t = t_axis(.3); x = blip(520, 1250, .14, curve=.7) * np.exp(-t_axis(.14) / .07)
    y = bell(note(91), .3, .5, .15) * .4
    return finish(reverb(stereo(mixdown([(x, 0, .8), (y, .06, 1)], .4)), IR_SMALL, .15), -17)


def s_unlock():
    click = hp(noise(.03) * np.exp(-t_axis(.03) / .003), 2000) * .8
    a = bell(note(81), .7, .7, .35); b = bell(note(88), .8, .7, .4)
    return finish(reverb(stereo(mixdown([(click, 0, 1), (click, .05, .7), (a, .08, .6), (b, .18, .7)], 1.1), .5), IR_SMALL, .22), -16)


def s_whoosh():
    d = .45; t = t_axis(d); x = noise(d)
    low = bp(x, 250, 1200); high = bp(x, 1500, 5200)
    k = np.clip(t / d, 0, 1); env = np.sin(np.pi * k) ** 2.5
    y = (low * (1 - k) * 1.2 + high * k * 0.7) * env
    return finish(stereo(mixdown([(y, 0, 1)], d), .8), -20)

def s_tick():
    x = mixdown([(marimba(note(96), .05), 0, .6), (hp(noise(.01) * np.exp(-t_axis(.01) / .0015), 3000), 0, .4)], .06)
    return finish(stereo(x), -24)


def s_quest():
    a = bell(note(84), .8, .7, .4); b = bell(note(91), .9, .7, .45)
    return finish(reverb(stereo(mixdown([(a, 0, .6), (b, .09, .7)], 1.1), .5), IR_SMALL, .2), -16)


def s_listen_on():
    a = blip(600, 900, .09) * env_ad(.09, .002, .03); b = blip(900, 1300, .09) * env_ad(.09, .002, .03)
    return finish(reverb(stereo(mixdown([(a, 0, .7), (b, .07, .8)], .25)), IR_SMALL, .12), -21)


def s_listen_off():
    a = blip(1300, 900, .09) * env_ad(.09, .002, .03); b = blip(900, 600, .09) * env_ad(.09, .002, .03)
    return finish(reverb(stereo(mixdown([(a, 0, .7), (b, .07, .8)], .25)), IR_SMALL, .12), -22)

SOUNDS = {
    'sfx-correct': s_correct, 'sfx-wrong': s_wrong, 'sfx-tap': s_tap, 'sfx-select': s_select, 'sfx-pop': s_pop,
    'sfx-combo': s_combo, 'sfx-lightning': s_lightning, 'sfx-chest': s_chest, 'sfx-levelup': s_levelup,
    'sfx-win': s_win, 'sfx-lose': s_lose, 'sfx-heart': s_heart, 'sfx-streak': s_streak, 'sfx-boost': s_boost,
    'sfx-pilz': s_pilz, 'sfx-unlock': s_unlock, 'sfx-whoosh': s_whoosh, 'sfx-tick': s_tick, 'sfx-quest': s_quest,
    'sfx-listen-on': s_listen_on, 'sfx-listen-off': s_listen_off,
}

def measure(st):
    import pyloudnorm as pyln
    peak = 20 * np.log10(np.max(np.abs(st)) + 1e-12)
    try:
        lufs = pyln.Meter(SR, block_size=min(0.4, len(st) / SR * 0.9)).integrated_loudness(st)
    except Exception:
        lufs = float('nan')
    mono = st.mean(1); spec = np.abs(np.fft.rfft(mono)); fr = np.fft.rfftfreq(len(mono), 1 / SR)
    centroid = float(np.sum(fr * spec) / (np.sum(spec) + 1e-9))
    dc = float(np.mean(mono))
    return dict(dauer_s=round(len(st) / SR, 3), spitze_dbfs=round(float(peak), 2), lufs=round(float(lufs), 1),
                schwerpunkt_hz=int(centroid), gleichanteil=round(dc, 5))

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', '..', 'BetterVok', 'Resources', 'Sounds')
    os.makedirs(out, exist_ok=True); report = {}
    for name, fn in SOUNDS.items():
        st = fn(); st = np.clip(st, -1, 1)
        wavfile.write(os.path.join(out, name + '.wav'), SR, (st * 32767).astype(np.int16))
        report[name] = measure(st)
        print(f"{name:18s} {report[name]}")
    json.dump(report, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'messwerte.json'), 'w'), indent=1)
