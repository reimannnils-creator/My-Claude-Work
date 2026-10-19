"""Refine a voice so *all* synthesized events match their originals in log-mel distance.

    python tools/fit_voice_mel.py DIR_WITH_WAVS [--start villager] [-o voice.json] [--jobs 3]

A second pass after ``villagertts.calibrate.fit_voice`` (which only matches the long-term spectrum):
the objective is the mean onset-aligned log-mel distance over every original sound.
"""

from __future__ import annotations

import argparse
import glob
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from villagertts import VillagerTTS  # noqa: E402
from villagertts.audio_io import read_wav  # noqa: E402
from villagertts.calibrate import FREE_PARAMS, apply_params  # noqa: E402
from villagertts.melmetric import mel_distance  # noqa: E402
from villagertts.voice import Voice, get_voice  # noqa: E402
from tools.measure import MAPPING  # noqa: E402

_REFS: dict = {}


def _load(dir_):
    for sound, (ev, var) in MAPPING.items():
        c = glob.glob(os.path.join(dir_, f"*{sound}.wav"))
        if c:
            _REFS[(ev, var)] = read_wav(c[0])


def _one(args):
    voice_dict, ev, var, ref, sr_ref = args
    tts = VillagerTTS(voice=Voice.from_dict(voice_dict))
    sp = tts.event(ev, var)
    return mel_distance(ref, sp.samples.astype(np.float64), sr_ref, sp.sr)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("dir")
    ap.add_argument("--start", default="villager")
    ap.add_argument("-o", "--out", default="voice_mel.json")
    ap.add_argument("--jobs", type=int, default=3)
    ap.add_argument("--maxiter", type=int, default=400)
    ap.add_argument("--free", default="floor,brightness,h1,breathiness,open_quotient,source_hp,h1_cut,"
                                      "bw1,bw2,bw3,bw4,jitter,shimmer")
    a = ap.parse_args()
    from scipy.optimize import minimize

    _load(a.dir)
    base = get_voice(a.start)
    names = [n for n in a.free.split(",") if n]
    extra = {"jitter": (0.005, 0.06), "shimmer": (0.02, 0.3)}
    bounds = {n: (FREE_PARAMS[n][2], FREE_PARAMS[n][3]) if n in FREE_PARAMS else extra[n] for n in names}

    def to_voice(x):
        known = [n for n in names if n in FREE_PARAMS]
        v = apply_params(base, known, [x[names.index(n)] for n in known])
        v = v.with_(hum=base.hum, shape=base.shape)
        return v.with_(**{n: float(x[names.index(n)]) for n in names if n not in FREE_PARAMS})

    def start_val(n):
        kind, key, _, _ = FREE_PARAMS.get(n, ("field", n, 0, 0))
        return getattr(base, str(key))

    x0 = np.array([np.clip(start_val(n), *bounds[n]) for n in names], dtype=float)
    lo = np.array([bounds[n][0] for n in names])
    hi = np.array([bounds[n][1] for n in names])

    pool = ProcessPoolExecutor(max_workers=a.jobs)

    def cost(x):
        if np.any(x < lo) or np.any(x > hi):
            return 1e3
        vd = to_voice(x).to_dict()
        jobs = [(vd, ev, var, ref, sr) for (ev, var), (ref, sr) in _REFS.items()]
        return float(np.mean(list(pool.map(_one, jobs))))

    c0 = cost(x0)
    print(f"Start: mittlere mel-Distanz {c0:.3f} dB", flush=True)
    res = minimize(cost, x0, method="Nelder-Mead",
                   options={"maxiter": a.maxiter, "xatol": 0.01, "fatol": 0.005, "adaptive": True})
    best = np.clip(res.x, lo, hi)
    final = cost(best)
    v = to_voice(best)
    v.save(a.out)
    print(f"Ende: {final:.3f} dB ({res.nfev} Auswertungen) -> {a.out}")
    for n, x in zip(names, best):
        print(f"  {n:14s} {start_val(n):9.4f} -> {x:9.4f}")


if __name__ == "__main__":
    main()
