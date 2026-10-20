"""Villager-News training data: transcripts, speaker selection, parallel Piper speech.

Step 1 of training the villager voice on the real villager lines of the "Villager News" add-on
(the add-on itself is not part of this repository – point the script at your copy):

    python tools/vn_dataset.py "Villager_News.mcaddon (entpackt)" WORK_DIR

* reads the exact subtitles of every voice line from the add-on script + language file
* converts the .ogg lines to 22.05 kHz mono WAV
* drops the Mayor (baby villager, ~450 Hz) by clustering voice features per dialog
* lets Piper (en_US-ryan, deterministic) speak every remaining line -> parallel corpus

Writes WORK_DIR/lines.json  [{file, text, speaker, split}] and WORK_DIR/{ref,piper}/<file>.wav
"""
import argparse, glob, json, os, re, subprocess, sys
from collections import Counter, defaultdict
from multiprocessing import Pool

import numpy as np
from scipy.io import wavfile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

SR = 22050


def read_lines(addon):
    """[{sound, file, dur, text, dialog}] from the add-on (subtitle keys -> en_US.lang)."""
    js = glob.glob(os.path.join(addon, "*BP*", "scripts", "**", "*.js"), recursive=True)
    lang_f = glob.glob(os.path.join(addon, "*RP*", "texts", "en_US.lang"))[0]
    defs_f = glob.glob(os.path.join(addon, "*RP*", "sounds", "sound_definitions.json"))[0]
    lang = {}
    for line in open(lang_f, encoding="utf-8"):
        if "=" in line and not line.startswith("#"):
            k, v = line.split("=", 1)
            lang[k.strip()] = v.split("\t#")[0].strip()
    defs = json.load(open(defs_f))["sound_definitions"]
    snd2file = {k: v["sounds"][0]["name"] for k, v in defs.items()}
    ent = re.compile(r'\{animationName:"[^"]+",soundId:"([^"]+)",duration:([\d.]+),weight:[\d.]+,aswuwr:\{(.*?)\}\}\}')
    dlg = re.compile(r'(\w+)=Dialog\.\w+\(\{id:"(\w+)",slhkqn:\[')
    rows = []
    for f in js:
        s = open(f, encoding="utf-8").read()
        starts = [(m.start(), m.group(2)) for m in dlg.finditer(s)]
        for m in ent.finditer(s):
            keys = re.findall(r'[\d.]+:\{ysyeto:"([^"]+)"\}', m.group(3) + "}")
            d = None
            for p, name in starts:
                if p < m.start():
                    d = name
            if m.group(1) in snd2file:
                rows.append({"sound": m.group(1), "file": snd2file[m.group(1)], "dur": float(m.group(2)),
                             "text": " ".join(lang.get(k, "") for k in keys).strip(), "dialog": d})
    return rows


def clean_text(t):
    t = re.sub(r"\*[^*]*\*", " ", t)          # *Gasp* stage directions
    t = re.sub(r"\([^)]*\)", " ", t)          # (sigh)
    t = re.sub(r"\s+", " ", t).strip()
    return t if len(re.findall(r"[A-Za-z]", t)) >= 2 else ""


def _voice_features(path):
    import parselmouth
    from scipy.fft import dct
    sr, x = wavfile.read(path)
    x = x.astype(np.float64) / 32768
    p = parselmouth.Sound(x, sr).to_pitch(time_step=0.01, pitch_floor=75, pitch_ceiling=700).selected_array["frequency"]
    v = p[p > 0]
    if len(v) < 10:
        return None
    nf, hop = 512, 220
    fr = np.array([x[i:i + nf] * np.hanning(nf) for i in range(0, len(x) - nf, hop)])
    P = np.abs(np.fft.rfft(fr, axis=1)) ** 2
    f = np.fft.rfftfreq(nf, 1 / sr)
    mel = lambda h: 2595 * np.log10(1 + h / 700)
    hz = 700 * (10 ** (np.linspace(mel(80), mel(8000), 42) / 2595) - 1)
    fb = np.array([np.clip(np.minimum((f - hz[i]) / (hz[i + 1] - hz[i]), (hz[i + 2] - f) / (hz[i + 2] - hz[i + 1])), 0, None) for i in range(40)])
    E = np.log(P @ fb.T + 1e-10)
    E = E[E.mean(1) > np.percentile(E.mean(1), 40)]
    C = dct(E, type=2, axis=1, norm="ortho")[:, 1:20]
    return np.concatenate([C.mean(0), C.std(0), [3 * np.log(np.median(v))]])


def pick_speakers(rows, ref_dir):
    """Label lines 'mayor' (the high baby voice cluster) or 'villager'."""
    from sklearn.mixture import GaussianMixture
    from sklearn.preprocessing import StandardScaler
    with Pool(4) as p:
        feats = p.map(_voice_features, [os.path.join(ref_dir, r["file"] + ".wav") for r in rows], chunksize=16)
    ok = [i for i, f in enumerate(feats) if f is not None]
    X = StandardScaler().fit_transform(np.array([feats[i] for i in ok]))
    lab = GaussianMixture(3, covariance_type="diag", random_state=0, n_init=3).fit_predict(X)
    f0 = np.exp(np.array([feats[i][-1] for i in ok]) / 3)
    mayor = int(np.argmax([np.median(f0[lab == c]) for c in range(3)]))
    # a dialog belongs to one character: majority vote per dialog
    per_dialog = defaultdict(list)
    for i, l in zip(ok, lab):
        per_dialog[rows[i]["dialog"]].append(l == mayor)
    for r in rows:
        r["speaker"] = "mayor" if np.mean(per_dialog.get(r["dialog"], [False])) > 0.5 else "villager"
    for i in set(range(len(rows))) - set(ok):
        rows[i]["speaker"] = "unvoiced"
    return rows


def _synth(args):
    text, out = args
    if os.path.exists(out):
        return out
    from villagertts.speech import speak
    from villagertts.audio_io import write_wav
    x, sr = speak(text, "en", 1.0)
    write_wav(out, np.asarray(x, dtype=np.float64), sr)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("addon", help="entpacktes Villager-News-Add-on (Ordner mit *BP* und *RP*)")
    ap.add_argument("work")
    a = ap.parse_args()
    ref_dir, pip_dir = os.path.join(a.work, "ref"), os.path.join(a.work, "piper")
    os.makedirs(ref_dir, exist_ok=True)
    os.makedirs(pip_dir, exist_ok=True)
    rows = read_lines(a.addon)
    print(len(rows), "Zeilen mit Untertitel")
    rp = glob.glob(os.path.join(a.addon, "*RP*"))[0]
    todo = []
    for r in rows:
        out = os.path.join(ref_dir, os.path.basename(r["file"]) + ".wav")
        if not os.path.exists(out):
            todo.append((os.path.join(rp, r["file"] + ".ogg"), out))
        r["file"] = os.path.basename(r["file"])
    with Pool(4) as p:
        p.map(_ffmpeg, todo, chunksize=16)
    rows = pick_speakers(rows, ref_dir)
    print(Counter(r["speaker"] for r in rows))
    for r in rows:
        r["clean"] = clean_text(r["text"])
        r["split"] = "test" if (hash_str(r["dialog"] or "") % 10 == 0) else "train"
    sel = [r for r in rows if r["speaker"] == "villager" and r["clean"]]
    with Pool(4) as p:
        p.map(_synth, [(r["clean"], os.path.join(pip_dir, r["file"] + ".wav")) for r in sel], chunksize=8)
    json.dump(rows, open(os.path.join(a.work, "lines.json"), "w"), ensure_ascii=False, indent=0)
    print(len(sel), "Villager-Zeilen mit Piper-Paar;", sum(r["split"] == "test" for r in sel), "davon Test")


def hash_str(s):
    h = 2166136261
    for c in s.encode():
        h = ((h ^ c) * 16777619) & 0xFFFFFFFF
    return h


def _ffmpeg(job):
    src, out = job
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-ac", "1", "-ar", str(SR), out], check=True)


if __name__ == "__main__":
    main()
