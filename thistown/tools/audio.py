#!/usr/bin/env python3
"""ThisTown audio: procedural music, sound effects and the final mix.

Everything is synthesised with numpy (no samples, no licences needed).

  python3 tools/audio.py mix <workdir> --mood lofi --seed 3 --out audio.wav
  python3 tools/audio.py music <mood> <seconds> <out.wav> [--seed N]
  python3 tools/audio.py sfx <name> <out.wav>
  python3 tools/audio.py list
"""
import argparse
import json
import os
import sys
import wave

import numpy as np

SR = 44100


# --------------------------------------------------------------------------- basics
def t_arr(d):
    return np.arange(int(d * SR)) / SR


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12.0)


def write_wav(path, x, sr=SR):
    x = np.asarray(x, dtype=np.float32)
    if x.ndim == 1:
        x = np.stack([x, x], axis=1)
    pk = np.max(np.abs(x)) or 1.0
    if pk > 0.98:
        x = x / pk * 0.98
    pcm = (x * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def read_wav_mono(path):
    with wave.open(path, 'rb') as w:
        n, ch, sw, sr = w.getnframes(), w.getnchannels(), w.getsampwidth(), w.getframerate()
        raw = w.readframes(n)
    if sw != 2:
        raise ValueError('only 16-bit wav supported: ' + path)
    x = np.frombuffer(raw, dtype='<i2').astype(np.float32) / 32768.0
    if ch > 1:
        x = x.reshape(-1, ch).mean(axis=1)
    if sr != SR:
        idx = np.arange(int(len(x) * SR / sr)) * (sr / SR)
        x = np.interp(idx, np.arange(len(x)), x).astype(np.float32)
    return x


def lowpass(x, fc, order=4):
    X = np.fft.rfft(x, axis=0)
    f = np.fft.rfftfreq(x.shape[0], 1 / SR)
    g = 1 / (1 + (f / fc) ** order)
    if x.ndim > 1:
        g = g[:, None]
    return np.fft.irfft(X * g, x.shape[0], axis=0)


def highpass(x, fc, order=2):
    X = np.fft.rfft(x, axis=0)
    f = np.fft.rfftfreq(x.shape[0], 1 / SR)
    g = 1 - 1 / (1 + (f / fc) ** order)
    if x.ndim > 1:
        g = g[:, None]
    return np.fft.irfft(X * g, x.shape[0], axis=0)


def reverb(x, wet=0.2, rt=0.9, seed=5):
    """Cheap stereo reverb: convolve with decaying noise via FFT."""
    rng = np.random.default_rng(seed)
    n = int(rt * SR)
    out = np.zeros_like(x)
    size = 1
    while size < x.shape[0] + n:
        size *= 2
    for c in range(x.shape[1]):
        ir = rng.standard_normal(n) * np.exp(-np.arange(n) / (SR * rt / 4.5))
        ir[:int(0.012 * SR)] *= np.linspace(0, 1, int(0.012 * SR))
        ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
        y = np.fft.irfft(np.fft.rfft(x[:, c], size) * np.fft.rfft(ir, size), size)[:x.shape[0]]
        out[:, c] = y
    return x * (1 - wet * 0.5) + out * wet


def place(buf, start_s, sig, gain=1.0, pan=0.0):
    i = int(round(start_s * SR))
    if i >= len(buf) or i + len(sig) <= 0:
        return
    a = max(0, -i)
    n = min(len(sig) - a, len(buf) - max(i, 0))
    if n <= 0:
        return
    i = max(i, 0)
    gl = gain * np.cos((pan + 1) * np.pi / 4)
    gr = gain * np.sin((pan + 1) * np.pi / 4)
    buf[i:i + n, 0] += sig[a:a + n] * gl
    buf[i:i + n, 1] += sig[a:a + n] * gr


# --------------------------------------------------------------------------- instruments (mono arrays)
def ep(f, d, vel=1.0):
    t = t_arr(d)
    sig = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) * np.exp(-t * 6) + 0.12 * np.sin(6 * np.pi * f * t) * np.exp(-t * 10)
    return sig * np.minimum(t / 0.004, 1) * np.exp(-t * 3.0) * vel


def pluck(f, d, vel=1.0):
    t = t_arr(d)
    sig = sum(np.sin(2 * np.pi * f * h * t) / h * np.exp(-t * (4 + 2.5 * h)) for h in range(1, 6))
    return sig * np.minimum(t / 0.002, 1) * vel


def marimba(f, d, vel=1.0):
    t = t_arr(d)
    sig = np.sin(2 * np.pi * f * t) * np.exp(-t * 9) + 0.4 * np.sin(2 * np.pi * f * 3.9 * t) * np.exp(-t * 28)
    return sig * vel


def musicbox(f, d, vel=1.0):
    t = t_arr(d)
    sig = np.sin(2 * np.pi * f * t) * np.exp(-t * 4.5) + 0.3 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 11) + 0.15 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 20)
    return sig * np.minimum(t / 0.002, 1) * vel


def pad(f, d, vel=1.0, bright=0.0):
    t = t_arr(d)
    sig = 0
    for dt, ph in [(-0.0045, 0.0), (0.0045, 1.3), (0.0, 2.1)]:
        sig = sig + np.sin(2 * np.pi * f * (1 + dt) * t + ph) + bright * 0.3 * np.sin(4 * np.pi * f * (1 + dt) * t + ph)
    e = np.minimum(t / 0.6, 1) * np.clip((d - t) / 0.8, 0, 1)
    return sig / 3 * e * vel


def saw(f, d, vel=1.0, detune=0.004):
    t = t_arr(d)
    sig = (((f * t) % 1) * 2 - 1) + (((f * (1 + detune) * t) % 1) * 2 - 1)
    return sig * 0.5 * vel


def bass(f, d, vel=1.0, decay=3.0):
    t = t_arr(d)
    sig = np.sin(2 * np.pi * f * t) + 0.28 * np.sin(4 * np.pi * f * t)
    return sig * np.minimum(t / 0.008, 1) * np.exp(-t * decay) * vel


def kick(vel=1.0, low=48, sweep=120):
    t = t_arr(0.35)
    ph = 2 * np.pi * np.cumsum(low + sweep * np.exp(-t * 24)) / SR
    return np.sin(ph) * np.exp(-t * 9) * vel


def snare(vel=1.0, rng=None):
    rng = rng or np.random.default_rng(1)
    t = t_arr(0.22)
    return (rng.standard_normal(len(t)) * np.exp(-t * 17) * 0.55 + np.sin(2 * np.pi * 190 * t) * np.exp(-t * 22) * 0.5) * vel


def hat(vel=1.0, open_=False, rng=None):
    rng = rng or np.random.default_rng(2)
    t = t_arr(0.12 if open_ else 0.05)
    n = rng.standard_normal(len(t) + 1)
    return np.diff(n) * np.exp(-t * (22 if open_ else 70)) * 0.5 * vel


def clap(vel=1.0, rng=None):
    rng = rng or np.random.default_rng(3)
    t = t_arr(0.25)
    out = np.zeros(len(t))
    for off in (0.0, 0.012, 0.026):
        i = int(off * SR)
        n = rng.standard_normal(len(t) - i)
        out[i:] += np.diff(np.append(n, 0)) * np.exp(-t[:len(t) - i] * (40 if off < 0.02 else 16))
    return out * 0.45 * vel


# --------------------------------------------------------------------------- music
QUAL = {
    'm7': [0, 3, 7, 10], 'maj7': [0, 4, 7, 11], '7': [0, 4, 7, 10], 'm': [0, 3, 7], 'M': [0, 4, 7],
    'dim': [0, 3, 6], 'sus': [0, 5, 7], 'm9': [0, 3, 7, 10, 14], 'add9': [0, 4, 7, 14],
}


def _swing(beat, i, amt=0.12):
    return (amt * beat) if i % 2 else 0.0


def pat_lofi(buf, t0, beat, chord, rootm, rng, bar, cfg):
    for n in chord:  # soft pad
        place(buf, t0, pad(hz(n + 12), beat * 4.1, 0.10), 1.0, rng.uniform(-0.5, 0.5))
    notes = chord + [chord[0] + 12, chord[2] + 12]
    for i in range(8):  # electric piano, eighth notes with swing, some rests
        if rng.random() < 0.28:
            continue
        n = notes[rng.integers(0, len(notes))] + 12
        place(buf, t0 + i * beat / 2 + _swing(beat, i), ep(hz(n), beat * 1.2, rng.uniform(0.35, 0.6)), 0.34, rng.uniform(-0.4, 0.4))
    place(buf, t0, bass(hz(rootm - 12), beat * 1.6, 0.8), 0.55)
    place(buf, t0 + beat * 2.5 + 0.03, bass(hz(rootm - 12 + (7 if bar % 2 else 0)), beat * 1.3, 0.7), 0.5)
    place(buf, t0, kick(0.9), 0.5)
    place(buf, t0 + beat * 2.5, kick(0.7), 0.42)
    for b in (1, 3):
        place(buf, t0 + beat * b, snare(0.6, rng), 0.34)
    for i in range(8):
        place(buf, t0 + i * beat / 2 + _swing(beat, i), hat(rng.uniform(0.25, 0.6), False, rng), 0.3, 0.3)


def pat_suspense(buf, t0, beat, chord, rootm, rng, bar, cfg):
    place(buf, t0, lowpass(saw(hz(rootm - 24), beat * 4.2, 0.5), 380), 0.8)
    place(buf, t0, lowpass(saw(hz(rootm - 12), beat * 4.2, 0.4, 0.007), 700), 0.5, -0.3)
    for k in (0, 0.55):  # heartbeat
        place(buf, t0 + k * beat, kick(0.8, 42, 70), 0.55 if k == 0 else 0.4)
        place(buf, t0 + beat * 2 + k * beat, kick(0.6, 42, 70), 0.4 if k == 0 else 0.28)
    for i in range(4):
        if rng.random() < 0.55:
            n = chord[rng.integers(0, len(chord))] + 24 + (1 if rng.random() < 0.3 else 0)
            place(buf, t0 + i * beat + rng.uniform(0, beat * 0.5), musicbox(hz(n), 2.0, 0.5), 0.28, rng.uniform(-0.7, 0.7))
    if bar % 4 == 3:
        t = t_arr(beat * 4)
        n = rng.standard_normal(len(t))
        place(buf, t0, np.diff(np.append(n, 0)) * (t / t[-1]) ** 2 * 0.25, 0.5)


def pat_upbeat(buf, t0, beat, chord, rootm, rng, bar, cfg):
    for b in range(4):
        place(buf, t0 + b * beat, kick(0.8), 0.42)
    for b in (1, 3):
        place(buf, t0 + b * beat, clap(0.8, rng), 0.42)
    for i in range(8):
        place(buf, t0 + i * beat / 2 + beat / 4 * (i % 2 == 1) * 0, hat(rng.uniform(0.3, 0.6), i % 4 == 3, rng), 0.28, 0.3)
    for b in (0, 1.5, 2, 3.5):
        place(buf, t0 + b * beat, bass(hz(rootm - 12 + (7 if b == 3.5 else 0)), beat * 0.45, 0.8, 5), 0.5)
    for i in range(8):
        if rng.random() < 0.2:
            continue
        n = chord[(i * 3 + bar) % len(chord)] + 12 + (12 if i % 4 == 3 else 0)
        place(buf, t0 + i * beat / 2, marimba(hz(n), beat * 0.6, 0.8), 0.34, rng.uniform(-0.5, 0.5))
    for n in chord:
        place(buf, t0, pad(hz(n), beat * 4.1, 0.07, 0.6), 1.0)


def pat_sad(buf, t0, beat, chord, rootm, rng, bar, cfg):
    for n in chord:
        place(buf, t0, pad(hz(n), beat * 4.2, 0.12), 1.0)
    seq = chord + chord[::-1]
    for i in range(8):
        if rng.random() < 0.15:
            continue
        place(buf, t0 + i * beat / 2, ep(hz(seq[i % len(seq)] + 12), beat * 2, 0.6), 0.3, rng.uniform(-0.3, 0.3))
    place(buf, t0, bass(hz(rootm - 12), beat * 3.6, 0.7, 0.8), 0.5)
    if bar % 2 == 1:
        place(buf, t0 + beat * 2.5, musicbox(hz(chord[2] + 24), 2.5, 0.5), 0.26, 0.4)


def pat_hype(buf, t0, beat, chord, rootm, rng, bar, cfg):
    for b in range(4):
        place(buf, t0 + b * beat, kick(1.0, 50, 130), 0.55)
    for b in (1, 3):
        place(buf, t0 + b * beat, clap(1.0, rng), 0.5)
    for i in range(16):
        place(buf, t0 + i * beat / 4, hat(rng.uniform(0.2, 0.55), i % 4 == 2, rng), 0.28, 0.3)
    for i in range(8):
        place(buf, t0 + i * beat / 2 + beat / 4, lowpass(saw(hz(rootm - 12), beat * 0.4, 0.6) * np.exp(-t_arr(beat * 0.4) * 5), 900), 0.45)
    for i in range(16):
        n = chord[(i + bar) % len(chord)] + 12 + (12 if (i // 4) % 2 else 0)
        place(buf, t0 + i * beat / 4, pluck(hz(n), beat * 0.5, 0.7), 0.26, rng.uniform(-0.5, 0.5))


def pat_mystery(buf, t0, beat, chord, rootm, rng, bar, cfg):
    for n in chord[:3]:
        place(buf, t0, pad(hz(n), beat * 4.2, 0.11, 0.2), 1.0)
    place(buf, t0, bass(hz(rootm - 12), beat * 3.8, 0.8, 0.7), 0.5)
    for i in range(8):
        if rng.random() < 0.45:
            continue
        n = chord[rng.integers(0, len(chord))] + 24
        place(buf, t0 + i * beat / 2, musicbox(hz(n), 1.8, 0.7), 0.3, rng.uniform(-0.8, 0.8))
    place(buf, t0 + beat * 3, kick(0.5, 44, 60), 0.3)


MOODS = {
    'lofi': dict(bpm=82, root=57, prog=[(0, 'm7'), (5, 'm7'), (10, '7'), (3, 'maj7')], pat=pat_lofi, lp=9000, rev=0.22, level=0.9),
    'suspense': dict(bpm=72, root=48, prog=[(0, 'm'), (1, 'M'), (0, 'm'), (6, 'dim')], pat=pat_suspense, lp=7000, rev=0.3, level=0.85),
    'upbeat': dict(bpm=118, root=60, prog=[(0, 'M'), (7, 'M'), (9, 'm'), (5, 'M')], pat=pat_upbeat, lp=14000, rev=0.12, level=0.8),
    'sad': dict(bpm=66, root=57, prog=[(0, 'm7'), (8, 'maj7'), (3, 'M'), (10, '7')], pat=pat_sad, lp=8000, rev=0.34, level=0.9),
    'hype': dict(bpm=140, root=52, prog=[(0, 'm'), (8, 'M'), (3, 'M'), (10, 'M')], pat=pat_hype, lp=15000, rev=0.1, level=0.75),
    'mystery': dict(bpm=78, root=50, prog=[(0, 'm'), (8, 'M'), (5, 'm'), (7, 'M')], pat=pat_mystery, lp=9000, rev=0.32, level=0.85),
}
MOODS['chill'] = MOODS['lofi']
MOODS['funny'] = MOODS['upbeat']
MOODS['horror'] = MOODS['suspense']
MOODS['drama'] = MOODS['sad']
MOODS['energetic'] = MOODS['hype']


def make_music(mood, dur, seed=1):
    cfg = MOODS.get(mood, MOODS['lofi'])
    rng = np.random.default_rng(seed)
    beat = 60.0 / cfg['bpm']
    total = dur + 3.0
    buf = np.zeros((int(total * SR), 2), dtype=np.float64)
    bars = int(total / (beat * 4)) + 1
    for bar in range(bars):
        off, q = cfg['prog'][bar % len(cfg['prog'])]
        chord = [cfg['root'] + off + x for x in QUAL[q]]
        cfg['pat'](buf, bar * beat * 4, beat, chord, cfg['root'] + off, rng, bar, cfg)
    buf = lowpass(buf, cfg['lp'])
    buf = reverb(buf, cfg['rev'], 0.9, seed)
    if mood in ('lofi', 'chill', 'sad', 'drama'):  # vinyl crackle
        clicks = (rng.random(len(buf)) < 0.00035) * rng.standard_normal(len(buf)) * 0.05
        buf += clicks[:, None]
    buf = buf[:int((dur + 0.5) * SR)]
    fade = int(0.8 * SR)
    buf[-fade:] *= np.linspace(1, 0, fade)[:, None]
    pk = np.max(np.abs(buf)) or 1
    return (buf / pk * cfg['level']).astype(np.float32)


# --------------------------------------------------------------------------- sound effects (mono)
def _noise(n, rng):
    return rng.standard_normal(n)


def sfx_whoosh(rng):
    t = t_arr(0.55)
    f = 250 + 2600 * (t / t[-1]) ** 1.4
    sig = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.35 + np.diff(np.append(_noise(len(t), rng), 0)) * 0.12
    return lowpass(sig, 4500) * np.sin(np.pi * t / t[-1]) ** 2 * 1.4


def sfx_pop(rng):
    t = t_arr(0.12)
    return np.sin(2 * np.pi * np.cumsum(900 * np.exp(-t * 30) + 220) / SR) * np.exp(-t * 28) * 0.9


def sfx_ding(rng):
    t = t_arr(1.0)
    return (np.sin(2 * np.pi * 1318 * t) + 0.4 * np.sin(2 * np.pi * 2637 * t) * np.exp(-t * 6)) * np.exp(-t * 4.5) * 0.55


def sfx_knock(rng):
    out = np.zeros(int(0.9 * SR))
    for k, off in enumerate((0.0, 0.2, 0.5)):
        t = t_arr(0.14)
        thump = (np.sin(2 * np.pi * (110 - 30 * t / 0.14) * t) * np.exp(-t * 28) + lowpass(_noise(len(t), rng) * np.exp(-t * 60), 1500) * 0.5)
        i = int(off * SR)
        out[i:i + len(t)] += thump * 0.9
    return out


def sfx_door(rng):
    t = t_arr(0.5)
    body = np.sin(2 * np.pi * 70 * t) * np.exp(-t * 9) + lowpass(_noise(len(t), rng), 800) * np.exp(-t * 14) * 0.6
    creak_t = t_arr(0.7)
    creak = np.sin(2 * np.pi * np.cumsum(420 + 140 * np.sin(creak_t * 18) + 120 * creak_t) / SR) * 0.15 * np.sin(np.pi * creak_t / 0.7)
    return np.concatenate([creak, body * 0.9])


def sfx_creak(rng):
    t = t_arr(1.1)
    return (np.sin(2 * np.pi * np.cumsum(320 + 90 * np.sin(t * 22) + 150 * t) / SR) * 0.2 + np.sin(2 * np.pi * np.cumsum(640 + 180 * np.sin(t * 17)) / SR) * 0.08) * np.sin(np.pi * t / 1.1)


def sfx_thud(rng):
    t = t_arr(0.35)
    return (np.sin(2 * np.pi * 62 * t) * np.exp(-t * 14) + lowpass(_noise(len(t), rng) * np.exp(-t * 35), 900) * 0.6) * 1.1


def sfx_boom(rng):
    t = t_arr(1.6)
    return (np.sin(2 * np.pi * np.cumsum(55 * np.exp(-t * 1.2) + 30) / SR) * np.exp(-t * 2.6) + lowpass(_noise(len(t), rng), 300) * np.exp(-t * 3) * 0.6) * 1.1


def sfx_impact(rng):
    return sfx_boom(rng) + np.concatenate([lowpass(_noise(int(0.15 * SR), rng), 3000) * np.exp(-t_arr(0.15) * 30) * 0.6, np.zeros(int(1.45 * SR))])


def sfx_gasp(rng):
    t = t_arr(0.45)
    n = highpass(_noise(len(t), rng), 600)
    n = lowpass(n, 3500)
    return n * (t / 0.18).clip(0, 1) * np.exp(-np.maximum(t - 0.2, 0) * 9) * 0.45


def sfx_heartbeat(rng):
    out = np.zeros(int(1.1 * SR))
    for off, v in ((0.0, 1.0), (0.22, 0.7)):
        k = kick(v, 45, 60)[:int(0.3 * SR)]
        out[int(off * SR):int(off * SR) + len(k)] += k
    return out


def sfx_horn(rng):
    t = t_arr(0.7)
    sig = np.sign(np.sin(2 * np.pi * 330 * t)) * 0.25 + np.sign(np.sin(2 * np.pi * 415 * t)) * 0.25
    return lowpass(sig, 2200) * np.minimum(t / 0.01, 1) * np.clip((0.7 - t) / 0.05, 0, 1)


def sfx_camera(rng):
    out = np.zeros(int(0.3 * SR))
    for off in (0.0, 0.07):
        t = t_arr(0.05)
        c = highpass(_noise(len(t), rng), 2500) * np.exp(-t * 90)
        i = int(off * SR)
        out[i:i + len(t)] += c * 0.9
    return out


def sfx_alarm(rng):
    t = t_arr(1.2)
    f = np.where((t * 4).astype(int) % 2 == 0, 880, 660)
    return lowpass(np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.22, 3000)


def sfx_sparkle(rng):
    out = np.zeros(int(0.9 * SR))
    for k in range(8):
        f = 2400 + rng.integers(0, 6) * 420
        t = t_arr(0.3)
        i = int(k * 0.07 * SR)
        s = np.sin(2 * np.pi * f * t) * np.exp(-t * 14) * 0.35
        out[i:i + len(t)] += s
    return out


def sfx_scratch(rng):
    t = t_arr(0.45)
    sig = np.sin(2 * np.pi * np.cumsum(800 + 900 * np.sin(t * 28) * np.exp(-t * 3)) / SR) * 0.2 + highpass(_noise(len(t), rng), 1500) * 0.35
    return sig * np.exp(-t * 4) * (t < 0.42)


def sfx_error(rng):
    t = t_arr(0.4)
    return lowpass(np.sign(np.sin(2 * np.pi * 150 * t)) * 0.4, 1800) * np.clip((0.4 - t) / 0.04, 0, 1)


def sfx_fail(rng):
    t = t_arr(1.1)
    f = 420 * np.exp(-t * 1.6)
    return lowpass(saw(1.0, 1.1) * 0 + (((np.cumsum(f) / SR) % 1) * 2 - 1) * 0.4, 1600) * np.exp(-t * 1.5) * (1 + 0.35 * np.sin(t * 38))


def sfx_success(rng):
    out = np.zeros(int(1.4 * SR))
    for k, f in enumerate((523, 659, 784, 1047)):
        t = t_arr(0.9)
        s = (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)) * np.exp(-t * 4.5) * 0.4
        i = int(k * 0.09 * SR)
        out[i:i + len(t)] += s
    return out


def sfx_stinger(rng):
    t = t_arr(1.4)
    sig = sum(saw(f, 1.4, 0.4) for f in (110, 116.5, 164.8, 233)) * np.exp(-t * 2.2)
    return lowpass(sig, 2500) * 0.6


def sfx_riser(rng):
    t = t_arr(2.0)
    return highpass(_noise(len(t), rng), 800) * (t / 2.0) ** 2 * 0.3 + np.sin(2 * np.pi * np.cumsum(200 + 1600 * (t / 2.0) ** 2) / SR) * (t / 2.0) ** 2 * 0.2


def sfx_step(rng):
    t = t_arr(0.09)
    return lowpass(_noise(len(t), rng) * np.exp(-t * 55), 900) * 0.7 + np.sin(2 * np.pi * 90 * t) * np.exp(-t * 40) * 0.35


def sfx_splash(rng):
    t = t_arr(0.9)
    return lowpass(highpass(_noise(len(t), rng), 500), 4000) * np.exp(-t * 4) * (t / 0.03).clip(0, 1) * 0.5


def sfx_laugh(rng):
    out = np.zeros(int(1.2 * SR))
    for k in range(5):
        t = t_arr(0.14)
        f = 260 - k * 12
        s = (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * 2 * f * t)) * np.sin(np.pi * t / 0.14) * 0.3
        i = int(k * 0.19 * SR)
        out[i:i + len(t)] += lowpass(s + _noise(len(t), rng) * 0.05, 3000)
    return out


def sfx_bruh(rng):
    t = t_arr(0.6)
    f = 140 * np.exp(-t * 0.8)
    s = (((np.cumsum(f) / SR) % 1) * 2 - 1)
    return lowpass(s, 1200) * 0.45 * np.minimum(t / 0.03, 1) * np.exp(-t * 2.4)


def sfx_switch(rng):
    t = t_arr(0.08)
    return lowpass(_noise(len(t), rng) * np.exp(-t * 80), 3000) * 0.8


SFX = {k[4:]: v for k, v in list(globals().items()) if k.startswith('sfx_') and callable(v)}
SFX_VOL = {'whoosh': 0.28, 'pop': 0.5, 'ding': 0.45, 'knock': 0.7, 'door': 0.7, 'creak': 0.5, 'thud': 0.7, 'boom': 0.8, 'impact': 0.8, 'gasp': 0.6,
           'heartbeat': 0.6, 'horn': 0.55, 'camera': 0.6, 'alarm': 0.45, 'sparkle': 0.5, 'scratch': 0.6, 'error': 0.5, 'fail': 0.5, 'success': 0.5,
           'stinger': 0.6, 'riser': 0.55, 'step': 0.22, 'splash': 0.6, 'laugh': 0.5, 'bruh': 0.6, 'switch': 0.5}
SFX_ALIASES = {'vine_boom': 'impact', 'knock_knock': 'knock', 'footstep': 'step', 'dun': 'stinger', 'jumpscare': 'stinger', 'click': 'switch', 'bell': 'ding',
               'cheer': 'success', 'sad': 'fail', 'wrong': 'error', 'record_scratch': 'scratch', 'honk': 'horn', 'scream': 'stinger', 'swoosh': 'whoosh', 'heart': 'heartbeat'}


def make_sfx(name, seed=0):
    name = SFX_ALIASES.get(name, name)
    if name not in SFX:
        return None
    return SFX[name](np.random.default_rng(seed + hash(name) % 1000)).astype(np.float64)


# --------------------------------------------------------------------------- mix
def smooth_env(x, win_s=0.05):
    w = max(1, int(win_s * SR))
    c = np.cumsum(np.abs(x))
    c = np.concatenate([[0], c])
    out = (c[w:] - c[:-w]) / w
    return np.concatenate([out, np.zeros(len(x) - len(out))])


def duck_curve(voice, attack=0.05, release=0.45, depth=0.65):
    """Gain curve (1 = music at full level) that dips while the voice speaks."""
    frame = int(SR / 100)
    env = smooth_env(voice, 0.06)
    env = env[:len(env) // frame * frame].reshape(-1, frame).max(axis=1)
    mask = (env > 0.012).astype(np.float64)
    g = np.zeros(len(mask))
    cur = 0.0
    a = 1 - np.exp(-1 / (attack * 100))
    r = 1 - np.exp(-1 / (release * 100))
    for i, m in enumerate(mask):
        cur += (m - cur) * (a if m > cur else r)
        g[i] = cur
    gain = 1 - depth * g
    x = np.linspace(0, len(gain) - 1, len(voice))
    return np.interp(x, np.arange(len(gain)), gain)


def mix(workdir, mood, seed, out_path, music_level=0.26, duck_depth=0.62):
    with open(os.path.join(workdir, 'timeline.json')) as f:
        tl = json.load(f)
    tpath = os.path.join(workdir, 'timings.json')
    timings = json.load(open(tpath)) if os.path.exists(tpath) else {'beats': []}
    dur = tl['duration']
    N = int((dur + 0.6) * SR)
    voice = np.zeros(N)
    for b in tl['beats']:
        p = os.path.join(workdir, 'voice', 'beat_%02d.wav' % b['i'])
        if not os.path.exists(p):
            continue
        v = read_wav_mono(p)
        bt = timings['beats'][b['i']] if b['i'] < len(timings.get('beats', [])) else {}
        i = int((b['t0'] + bt.get('lead', 0.03)) * SR)
        n = min(len(v), N - i)
        if n > 0:
            voice[i:i + n] += v[:n]
    music = make_music(mood, dur + 0.5, seed).astype(np.float64)
    if len(music) < N:
        music = np.pad(music, ((0, N - len(music)), (0, 0)))
    music = music[:N]
    gain = duck_curve(voice, depth=duck_depth)
    music *= (music_level * gain)[:, None]
    mixbuf = music.copy()
    mixbuf[:, 0] += voice
    mixbuf[:, 1] += voice
    # sfx: explicit events + automatic whooshes at cuts
    events = list(tl.get('sfx', []))
    for b in tl['beats'][1:]:
        events.append({'t': b['t0'] - 0.04, 'name': 'whoosh', 'vol': 0.8})
    sfxbuf = np.zeros((N, 2))
    rng = np.random.default_rng(seed)
    for e in events:
        s = make_sfx(e['name'], seed)
        if s is None:
            print('warn: unknown sfx', e['name'], file=sys.stderr)
            continue
        vol = SFX_VOL.get(SFX_ALIASES.get(e['name'], e['name']), 0.5) * (e.get('vol') or 1.0)
        pan = rng.uniform(-0.25, 0.25)
        place(sfxbuf, max(0.0, e['t']), s, vol * 0.7, pan)
    mixbuf += sfxbuf
    write_wav(out_path, mixbuf)
    return out_path


def main():
    ap = argparse.ArgumentParser()
    sp = ap.add_subparsers(dest='cmd')
    m = sp.add_parser('mix'); m.add_argument('workdir'); m.add_argument('--mood', default='lofi'); m.add_argument('--seed', type=int, default=1); m.add_argument('--out', default=None)
    m.add_argument('--music-level', type=float, default=0.26)
    mu = sp.add_parser('music'); mu.add_argument('mood'); mu.add_argument('seconds', type=float); mu.add_argument('out'); mu.add_argument('--seed', type=int, default=1)
    s = sp.add_parser('sfx'); s.add_argument('name'); s.add_argument('out')
    sp.add_parser('list')
    a = ap.parse_args()
    if a.cmd == 'mix':
        out = a.out or os.path.join(a.workdir, 'audio_mix.wav')
        print('wrote', mix(a.workdir, a.mood, a.seed, out, a.music_level))
    elif a.cmd == 'music':
        write_wav(a.out, make_music(a.mood, a.seconds, a.seed)); print('wrote', a.out)
    elif a.cmd == 'sfx':
        write_wav(a.out, make_sfx(a.name)); print('wrote', a.out)
    elif a.cmd == 'list':
        print('moods:', ', '.join(sorted(MOODS))); print('sfx:', ', '.join(sorted(SFX)), '| aliases:', ', '.join(sorted(SFX_ALIASES)))
    else:
        ap.print_help()


if __name__ == '__main__':
    main()
