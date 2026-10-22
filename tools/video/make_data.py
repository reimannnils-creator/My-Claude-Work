"""Audio analysis for the music video: per-frame (60 Hz) envelopes, a 24-band spectrum and refined lyric timings.

Writes data/av.js (window.AV) and data/cues.js (window.CUES). Run with the song2 venv python.
"""
import base64, json, os, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import stft, butter, sosfilt

AR = "/tmp/claude-0/-home-user-My-Claude-Work/5499eaa0-05e3-580c-9777-18ac2159b91f/scratchpad/song2"
SONG = os.path.join(AR, "out", sys.argv[1] if len(sys.argv) > 1 else "song2_v3.wav")
FPS = 60
HERE = os.path.dirname(os.path.abspath(__file__))


def load(path):
    sr, x = wavfile.read(path)
    if x.dtype.kind == "i":
        x = x.astype(np.float32) / np.iinfo(x.dtype).max
    x = x.astype(np.float32)
    if x.ndim == 2:
        x = x.mean(axis=1)
    return sr, x


def smooth(env, attack, release):
    """One-pole attack/release follower on a FPS-rate envelope."""
    a = np.exp(-1.0 / (attack * FPS)) if attack > 0 else 0.0
    r = np.exp(-1.0 / (release * FPS))
    out = np.zeros_like(env)
    y = 0.0
    for i, v in enumerate(env):
        c = a if v > y else r
        y = c * y + (1 - c) * v
        out[i] = y
    return out


def rms_env(x, sr, n):
    hop = sr / FPS
    win = int(sr / 30)
    e = np.zeros(n, np.float32)
    for i in range(n):
        c = int(i * hop)
        seg = x[max(0, c - win // 2): c + win // 2]
        e[i] = np.sqrt(np.mean(seg ** 2)) if len(seg) else 0
    return e


def norm(e, pct=98.5):
    p = np.percentile(e[e > 1e-5], pct) if np.any(e > 1e-5) else 1.0
    return np.clip(e / p, 0, 1.2)


def u8(e):
    return base64.b64encode(np.clip(np.round(e * 200), 0, 255).astype(np.uint8).tobytes()).decode()


sr, mix = load(SONG)
n = int(len(mix) / sr * FPS)
ch = {}


def band(x, lo, hi):
    sos = butter(4, [lo, hi], btype="band", fs=sr, output="sos") if lo else butter(4, hi, btype="low", fs=sr, output="sos")
    return sosfilt(sos, x)


ch["rms"] = smooth(norm(rms_env(mix, sr, n)), 0.01, 0.12)
ch["low"] = smooth(norm(rms_env(band(mix, 0, 140), sr, n)), 0.008, 0.10)
ch["mid"] = smooth(norm(rms_env(band(mix, 300, 2500), sr, n)), 0.01, 0.10)
ch["high"] = smooth(norm(rms_env(band(mix, 5000, 16000), sr, n)), 0.006, 0.09)

for name, files in {
    "vox": ["vox_lead"], "drums": ["drums"], "bass": ["bass808", "bass_pick"], "lead": ["lead"],
    "gtr": ["gtr_dist"], "strings": ["strings", "pad"], "arp": ["arp", "glock"], "sfx": ["sfx", "fx"],
    "keys": ["keys"], "gang": ["vox_gang", "vox_harm", "vox_double"],
}.items():
    acc = None
    for f in files:
        p = os.path.join(AR, "stems", f + ".wav")
        if not os.path.exists(p):
            continue
        s2, x = load(p)
        acc = x if acc is None else acc[: min(len(acc), len(x))] + x[: min(len(acc), len(x))]
    e = rms_env(acc, 44100, n)
    ch[name] = smooth(norm(e), 0.008 if name != "vox" else 0.012, 0.09 if name != "vox" else 0.07)

# percussive hits: positive flux of the drums stem (snare/hat accents)
s2, d = load(os.path.join(AR, "stems", "drums.wav"))
dd = rms_env(band(d, 1500, 9000), 44100, n)
flux = np.maximum(0, np.diff(dd, prepend=0))
ch["perc"] = smooth(norm(flux, 97), 0.0, 0.07)

# 24-band spectrum, log spaced 45 Hz .. 15 kHz
nper = 2048
f, tt, Z = stft(mix, fs=sr, nperseg=nper, noverlap=nper - int(sr / FPS), boundary=None, padded=False)
mag = np.abs(Z)
edges = np.geomspace(45, 15000, 25)
bands = np.zeros((mag.shape[1], 24), np.float32)
for b in range(24):
    sel = (f >= edges[b]) & (f < edges[b + 1])
    bands[:, b] = mag[sel].mean(axis=0) if sel.any() else 0
db = 20 * np.log10(bands + 1e-6)
tilt = np.linspace(0, 18, 24)  # compensate the natural spectral tilt
sp = np.clip((db + tilt - (-62)) / 38, 0, 1)
if len(sp) < n:
    sp = np.vstack([sp, np.zeros((n - len(sp), 24), np.float32)])
sp = sp[:n]
spo = np.zeros_like(sp)
y = np.zeros(24)
for i in range(n):
    c = np.where(sp[i] > y, 0.35, 0.82)
    y = c * y + (1 - c) * sp[i]
    spo[i] = y
spec = base64.b64encode(np.clip(np.round(spo * 255), 0, 255).astype(np.uint8).tobytes()).decode()

av = {"fps": FPS, "n": n, "ch": {k: u8(v) for k, v in ch.items()}, "bands": 24, "spec": spec}
with open(os.path.join(HERE, "data", "av.js"), "w") as fh:
    fh.write("window.AV=" + json.dumps(av, separators=(",", ":")) + ";\n")

# refined lyric timings from the lead vocal envelope
cues = json.load(open(os.path.join(AR, "out", "cues.json")))
venv = ch["vox"]
for ln in cues["lines"]:
    a, b = int((ln["start"] - 0.2) * FPS), int((ln["end"] + 0.4) * FPS)
    seg = venv[max(0, a): b]
    if seg.max() < 0.05:
        ln["vs"], ln["ve"] = ln["start"], ln["end"]
        continue
    thr = 0.12 * seg.max()
    idx = np.where(seg > thr)[0]
    ln["vs"] = round(max(0, a) / FPS + idx[0] / FPS, 3)
    ln["ve"] = round(max(0, a) / FPS + idx[-1] / FPS, 3)
with open(os.path.join(HERE, "data", "cues.js"), "w") as fh:
    fh.write("window.CUES=" + json.dumps(cues, separators=(",", ":")) + ";\n")
print("frames", n, "av.js", os.path.getsize(os.path.join(HERE, "data", "av.js")) // 1024, "KB")
for ln in cues["lines"][:6] + cues["lines"][20:24]:
    print(ln["id"], ln["start"], ln["end"], "voiced", ln["vs"], ln["ve"])
