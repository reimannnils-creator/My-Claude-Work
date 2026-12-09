#!/usr/bin/env python3
"""ElevenLabs-Klänge (tools/sound/elevenlabs/*.mp3) → Resources/Sounds/sfx-*.wav.

Schneidet Stille vorn und hinten ab, blendet kurz ein und aus, normalisiert auf -1 dBFS Spitze
und schreibt 44,1 kHz, 16 Bit, Stereo (wie die bisherigen Dateien).
Aufruf:  python3 tools/sound/import_elevenlabs.py          (alle aus elevenlabs_manifest.json)
Braucht ffmpeg und numpy.
"""
import json, os, subprocess, sys, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "BetterVok", "Resources", "Sounds")
SR = 44100

def decode(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()

def trim(x, floor_db=-42.0, pre=0.015, tail=0.18, max_len=3.2):
    pk = float(np.abs(x).max()) or 1.0
    w = int(SR * 0.01)
    n = len(x) // w
    env = np.sqrt((x[:n * w].reshape(n, w) ** 2).mean(1)) + 1e-9
    act = np.where(20 * np.log10(env / pk) > floor_db)[0]
    if len(act) == 0:
        return x
    s = max(0, int((act[0] * 0.01 - pre) * SR))
    e = min(len(x), int(((act[-1] + 1) * 0.01 + tail) * SR))
    e = min(e, s + int(max_len * SR))
    return x[s:e]

def finish(x, fade_in=0.004, fade_out=0.06, peak_db=-1.0):
    x = x.copy()
    fi, fo = int(fade_in * SR), min(int(fade_out * SR), len(x) // 2)
    if fi: x[:fi] *= np.linspace(0, 1, fi)
    if fo: x[-fo:] *= np.linspace(1, 0, fo)
    pk = float(np.abs(x).max()) or 1.0
    return x * (10 ** (peak_db / 20) / pk)

def write_wav(path, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2")
    st = np.repeat(pcm[:, None], 2, axis=1)
    with wave.open(path, "wb") as f:
        f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR)
        f.writeframes(st.tobytes())

def main():
    man = json.load(open(os.path.join(HERE, "elevenlabs_manifest.json"), encoding="utf-8"))
    os.makedirs(OUT, exist_ok=True)
    for name, info in man["klaenge"].items():
        src = os.path.join(HERE, "elevenlabs", info["datei"] + ".mp3")
        x = finish(trim(decode(src), max_len=info.get("max", 3.2)), fade_out=0.04 if info.get("max") else 0.06)
        write_wav(os.path.join(OUT, name + ".wav"), x)
        print(f"{name:14s} {len(x) / SR:5.2f} s  <- {info['datei']}.mp3")

if __name__ == "__main__":
    sys.exit(main())
