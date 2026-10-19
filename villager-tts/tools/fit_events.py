"""Refine each villager sound event so its log-mel spectrogram matches the original recording.

    python tools/fit_events.py DIR_WITH_WAVS [-o villagertts/event_fit.json] [--jobs 3]

Files are named like the game's (idle1.wav, yes2.wav, ...; see MAPPING in tools/measure.py).
For every event take the units' duration, gap, onset length, pitch offset/glide size, energy,
voicing, breath, growl, creak and grit are optimised (bounded, with a mild pull towards the
hand-built starting point) to minimise the onset-aligned log-mel distance. Results are written as
JSON overrides that ``villagertts.events`` applies on top of the built-in shapes.
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from villagertts import VillagerTTS  # noqa: E402
from villagertts.analysis import active_duration  # noqa: E402
from villagertts.audio_io import read_wav  # noqa: E402
from villagertts.events import event_units  # noqa: E402
from villagertts.melmetric import _onset, log_mel, mel_distance  # noqa: E402
from villagertts.phones import ONSETS  # noqa: E402
from tools.measure import MAPPING  # noqa: E402

# key -> (low, high)
BOUNDS = {
    "dur": (0.5, 2.0), "gap": (0.0, 0.25), "onset_dur": (0.0, 0.25), "pitch": (-3.0, 3.0),
    "glide": (0.6, 1.5), "energy": (0.4, 2.5), "voicing": (0.1, 1.0), "breath": (0.0, 2.5),
    "growl": (0.0, 1.0), "creak": (0.0, 1.0), "grit": (0.1, 6.0),
}


def start_values(u, last: bool) -> dict:
    d = {"dur": 1.0, "pitch": 0.0, "glide": 1.0, "energy": 1.0, "voicing": u.voicing,
         "breath": u.breath, "growl": u.growl, "creak": u.creak, "grit": 1.0}
    if not last:
        d["gap"] = u.gap_after
    if u.onset != "":
        d["onset_dur"] = ONSETS[u.onset].dur if u.onset_dur is None else u.onset_dur
    return d


def praat_features(x, sr):
    """(mean HNR in dB, f0 contour from the onset on, Praat, 10 ms steps).

    The mel distance alone happily fills the spectrum with noise and flattens pitch glides, so
    periodicity and the pitch contour are anchored with these two.
    """
    import parselmouth
    from parselmouth.praat import call
    s = parselmouth.Sound(np.asarray(x, dtype=np.float64), sampling_frequency=sr)
    hnr = call(s.to_harmonicity_cc(time_step=0.01, minimum_pitch=70), "Get mean", 0, 0)
    f0 = s.to_pitch_ac(time_step=0.01, pitch_floor=70, pitch_ceiling=450, very_accurate=False,
                       octave_jump_cost=0.6, voicing_threshold=0.45).selected_array["frequency"]
    return (float(hnr) if np.isfinite(hnr) else 0.0), f0[_onset(log_mel(x, sr)):]


def contour_error(f_ref, f_syn):
    """RMS difference in semitones over frames that are voiced in both (0 if too few overlap)."""
    n = min(len(f_ref), len(f_syn))
    a, b = f_ref[:n], f_syn[:n]
    ok = (a > 0) & (b > 0)
    if ok.sum() < 4:
        return 0.0
    return float(np.sqrt(np.mean((12 * np.log2(a[ok] / b[ok])) ** 2)))


def fit_one(job):
    name, variant, ref_path, maxiter = job
    from scipy.optimize import minimize

    ref, sr_ref = read_wav(ref_path)
    ref_hnr, ref_f0 = praat_features(ref, sr_ref)
    ref_dur = active_duration(ref, sr_ref)
    tts = VillagerTTS()
    base_units = event_units(name, variant, 0, overrides=[])
    layout = []                                  # (unit index, key) per parameter
    x0 = []
    for ui, u in enumerate(base_units):
        for k, v in start_values(u, ui == len(base_units) - 1).items():
            layout.append((ui, k))
            x0.append(v)
    x0 = np.array(x0, dtype=float)
    lo = np.array([BOUNDS[k][0] for _, k in layout])
    hi = np.array([BOUNDS[k][1] for _, k in layout])
    x0 = np.clip(x0, lo, hi)
    span = np.maximum(hi - lo, 1e-9)

    def to_overrides(x):
        ov = [dict() for _ in base_units]
        for (ui, k), v in zip(layout, x):
            ov[ui][k] = float(v)
        return ov

    def synth(x):
        units = event_units(name, variant, 0, overrides=to_overrides(x))
        sp = tts._render_units(units, tts.voice, "de", f"fit-{name}-{variant}",
                               {"speed": 1.0, "seed": 0, "lofi": 0.0, "volume": 1.0})
        return sp.samples.astype(np.float64), sp.sr

    def cost(x):
        y, sr = synth(x)
        d = mel_distance(ref, y, sr_ref, sr)
        hnr, f0 = praat_features(y, sr)
        d += 0.7 * abs(hnr - ref_hnr)                                   # keep the original's roughness
        d += 1.2 * contour_error(ref_f0, f0)                            # keep the pitch contour
        dur = active_duration(y, sr)
        if dur > 0 and ref_dur > 0:
            d += 6.0 * abs(np.log2(dur / ref_dur))                      # keep the length
        return d + 0.8 * float(np.mean(((x - x0) / span) ** 2))

    c0 = cost(x0)
    res = minimize(cost, x0, method="Powell", bounds=list(zip(lo, hi)),
                   options={"maxiter": maxiter, "xtol": 1e-2, "ftol": 1e-3})
    x = np.clip(res.x, lo, hi)
    y, sr = synth(x)
    final = mel_distance(ref, y, sr_ref, sr)
    y0, sr0 = synth(x0)
    start = mel_distance(ref, y0, sr_ref, sr0)
    return f"{name}:{variant}", to_overrides(x), start, final, int(res.nfev), c0


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("dir")
    ap.add_argument("-o", "--out", default=os.path.join(os.path.dirname(__file__), "..", "villagertts", "event_fit.json"))
    ap.add_argument("--jobs", type=int, default=3)
    ap.add_argument("--maxiter", type=int, default=6)
    ap.add_argument("--only", help="comma separated list of sound names (e.g. idle1,yes2)")
    a = ap.parse_args()

    only = set(a.only.split(",")) if a.only else None
    jobs = []
    for sound, (ev, var) in MAPPING.items():
        if only and sound not in only:
            continue
        cands = glob.glob(os.path.join(a.dir, f"*{sound}.wav"))
        if cands:
            jobs.append((ev, var, cands[0], a.maxiter))
    results = {}
    if os.path.exists(a.out) and only:
        with open(a.out, encoding="utf-8") as fh:
            results = json.load(fh)
    with ProcessPoolExecutor(max_workers=a.jobs) as pool:
        for key, ov, start, final, nfev, _ in pool.map(fit_one, jobs):
            results[key] = [{k: round(v, 5) for k, v in d.items()} for d in ov]
            print(f"{key:12s} mel-Distanz {start:5.2f} -> {final:5.2f} dB  ({nfev} Auswertungen)", flush=True)
    with open(a.out, "w", encoding="utf-8") as fh:
        json.dump(results, fh, indent=1, sort_keys=True)
    print("geschrieben:", os.path.abspath(a.out))


if __name__ == "__main__":
    main()
