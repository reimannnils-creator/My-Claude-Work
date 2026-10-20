"""Step 4: end-to-end calibration of register and tempo on training lines.

    python tools/vn_calibrate.py WORK_DIR [-n 60]

Speaks training lines with the full engine (Piper -> villager voice), compares pitch median (WORLD dio) and
active duration (-30 dB) with the real line, same measure on both, and stores the median corrections in the
model ("prosody": register_calib_st). Run it again after a change: corrections accumulate.
The duration ratio is only reported: the tempo comes from the voiced parts (tools/vn_prosody.py), because
whole-line durations of the real lines include drawn-out interjections ("Aaghh!") and breaths.
"""
import argparse, json, os, re, sys

import numpy as np
import pyworld as pw
from scipy.io import wavfile
from scipy.signal import resample_poly

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from villagertts import VillagerTTS  # noqa: E402
from villagertts.analysis import active_duration  # noqa: E402

MODEL = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "villagertts", "data", "vn_model.json")


def f0_of(x, sr):
    x = np.ascontiguousarray(x.astype(np.float64))
    f0, t = pw.dio(x, sr, f0_floor=65.0, f0_ceil=700.0, frame_period=5.0)
    return pw.stonemask(x, f0, t, sr)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("work")
    ap.add_argument("-n", type=int, default=60)
    a = ap.parse_args()
    lines = [r for r in json.load(open(os.path.join(a.work, "lines.json")))
             if r["speaker"] == "villager" and r["clean"] and r["split"] == "train"
             and r["clean"] == re.sub(r"\s+", " ", r["text"]).strip()]
    lines = lines[:: max(1, len(lines) // a.n)][: a.n]
    tts = VillagerTTS(lang="en", mode="speech")
    dp, dt = [], []
    for r in lines:
        y = tts.synthesize(r["clean"]).samples.astype(np.float64)
        y = resample_poly(y, 1, 2)
        sr, x = wavfile.read(os.path.join(a.work, "ref", r["file"] + ".wav"))
        fo, fr = f0_of(y, 22050), f0_of(x / 32768.0, sr)
        if (fo > 0).sum() < 10 or (fr > 0).sum() < 10:
            continue
        dp.append(12 * np.log2(np.median(fr[fr > 0]) / np.median(fo[fo > 0])))
        dt.append(active_duration(x / 32768.0, sr) / active_duration(y, 22050))
    corr_p, corr_t = float(np.median(dp)), float(np.median(dt))
    m = json.load(open(MODEL))
    pr = m["prosody"]
    pr["register_calib_st"] = round(pr.get("register_calib_st", 0.0) + corr_p, 2)
    json.dump(m, open(MODEL, "w"))
    print(f"{len(dp)} Zeilen: Tonhöhe echt - unsere = {corr_p:+.2f} Halbtöne, Dauer echt/unsere = {corr_t:.3f}")
    print("gespeichert: register_calib_st =", pr["register_calib_st"])


if __name__ == "__main__":
    main()
