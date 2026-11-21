"""Real (third-party) phonk for the stage videos: cuts a track from assets/music on a kick, boosts the bass a little and detects the kicks (the picture vibrates on them).
Track used: Alec Penn Radio "Phonk" (archive.org/details/alecpennradio-phonk), CC0 (public domain dedication, AI co-created) - no credit needed, a courtesy credit is in UPLOAD.md."""
import pathlib

import numpy as np

import audio_lib as A

MUSIC = pathlib.Path(__file__).resolve().parent.parent / "assets" / "music"
SR = A.SR


def kicks_of(x, min_gap=0.2):
    """(time, strength) of strong low-band hits"""
    lo = A.fft_filter(x, None, 150)
    env = np.abs(lo)
    k = int(0.012 * SR)
    env = np.convolve(env, np.ones(k) / k, mode="same")
    hop = int(0.01 * SR)
    e = env[::hop]
    d = np.maximum(0, np.diff(e, prepend=0))
    thr = np.percentile(d, 93)
    out, last = [], -1.0
    for i in np.flatnonzero(d > thr):
        t = i * 0.01
        if t - last >= min_gap:
            out.append((t, float(np.clip(d[i] / (d.max() + 1e-9) * 1.6, 0.55, 1.0))))
            last = t
    return out


def cut(name, start_guess, length, bass_db=4.0, target_rms=0.12):
    """returns (mono float32 music of `length` seconds starting on a kick near start_guess, [(t, strength)] kicks relative to the start)"""
    x = A.decode(MUSIC / name)
    ks = kicks_of(x[int((start_guess - 2) * SR): int((start_guess + 4) * SR)])
    start = start_guess
    if ks:
        best = max(ks, key=lambda k: k[1])
        start = start_guess - 2 + best[0]
    seg = x[int(start * SR): int((start + length) * SR)].copy()
    if len(seg) < int(length * SR):                                     # too short: loop the tail with a crossfade
        seg = np.concatenate([seg, np.zeros(int(length * SR) - len(seg), dtype=np.float32)])
    low = A.fft_filter(seg, None, 120)
    seg = seg + low * (10 ** (bass_db / 20.0) - 1.0)                    # more bass
    seg = np.tanh(seg * 1.15) / np.tanh(1.15)
    seg *= target_rms / (np.sqrt((seg ** 2).mean()) + 1e-9)
    fi = int(0.03 * SR)
    seg[:fi] *= np.linspace(0, 1, fi)
    return seg.astype(np.float32), kicks_of(seg)
