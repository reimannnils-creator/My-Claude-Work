"""Step 3: prosody of the Villager-News lines (pitch register per sentence type, melody, tempo).

    python tools/vn_prosody.py WORK_DIR [-m villagertts/data/vn_model.json]

Measured with Praat (parselmouth) on the villager lines and their Piper twins, written into the model
under "prosody":
* register: median pitch of a line (Hz) and the offset per sentence type (".", "?", "!", "!!", "...", CAPS)
* melody: pitch spread inside a line, villager / Piper
* tempo: voiced duration villager / Piper for lines without stage directions
"""
import argparse, json, os, re
from multiprocessing import Pool

import numpy as np
import parselmouth


def pitch(path):
    s = parselmouth.Sound(path)
    p = s.to_pitch_ac(time_step=0.01, pitch_floor=75, pitch_ceiling=700, octave_jump_cost=0.6).selected_array["frequency"]
    v = p[p > 0]
    return 12 * np.log2(v) if len(v) > 10 else None


def kind(text):
    """Sentence type of a line, as used by the engine and the page."""
    t = text.strip()
    n_ex = t.count("!")
    if n_ex >= 3:
        return "!!!"
    if n_ex == 2:
        return "!!"
    if n_ex == 1:
        return "!"
    if "..." in t or "…" in t:
        return "..."
    if t.endswith("?"):
        return "?"
    return "."


def one(job):
    work, r = job
    a = pitch(os.path.join(work, "ref", r["file"] + ".wav"))
    b = pitch(os.path.join(work, "piper", r["file"] + ".wav"))
    if a is None or b is None:
        return None
    return {"kind": kind(r["text"]), "caps": bool(re.search(r"\b[A-Z]{3,}\b", r["text"])),
            "plain": r["clean"] == re.sub(r"\s+", " ", r["text"]).strip(),
            "med": float(np.median(a)), "std_v": float(np.std(a)), "std_p": float(np.std(b)),
            "n_v": len(a), "n_p": len(b)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("work")
    ap.add_argument("-m", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "villagertts", "data", "vn_model.json"))
    a = ap.parse_args()
    lines = [r for r in json.load(open(os.path.join(a.work, "lines.json"))) if r["speaker"] == "villager" and r["clean"]]
    with Pool(4) as p:
        res = [x for x in p.map(one, [(a.work, r) for r in lines], chunksize=16) if x]
    med_all = np.median([r["med"] for r in res])
    offsets = {}
    for k in (".", "?", "!", "!!", "!!!", "..."):
        v = [r["med"] for r in res if r["kind"] == k and not r["caps"]]
        offsets[k] = round(float(np.median(v) - med_all), 2) if len(v) >= 10 else 0.0
    caps = [r["med"] - med_all - offsets[r["kind"]] for r in res if r["caps"]]   # on top of the sentence type
    offsets["caps"] = round(float(np.median(caps)), 2) if len(caps) >= 10 else 0.0
    plain = [r for r in res if r["plain"]]
    melody = float(np.median([r["std_v"] / r["std_p"] for r in plain]))
    tempo = float(np.median([r["n_v"] / r["n_p"] for r in plain]))
    pros = {"register_hz": round(float(2 ** (med_all / 12)), 1), "offsets_st": offsets,
            "melody": round(melody, 3), "tempo": round(tempo, 3), "n_lines": len(res)}
    print(json.dumps(pros, indent=1))
    m = json.load(open(a.m))
    m["prosody"] = pros
    json.dump(m, open(a.m, "w"))
    print("->", a.m)


if __name__ == "__main__":
    main()
