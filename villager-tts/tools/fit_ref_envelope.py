"""Mittlere Spektralhüllkurve (WORLD) einer Menge Referenz-Sprachaufnahmen -> villagertts/data/ref_envelope.json.

Aufruf: python tools/fit_ref_envelope.py ordner_mit_wavs [-o villagertts/data/ref_envelope.json]
Die Hüllkurve ist das Ziel, auf das der Vocoder (speech-Modus) die Sprache spektral zieht.
"""
import argparse, glob, json, os
import numpy as np
import pyworld as pw
from scipy.io import wavfile
from scipy.signal import resample_poly

SR, NFFT, NPTS = 22050, 1024, 64


def curve(path):
    sr, x = wavfile.read(path)
    x = x.astype(np.float64) / 32768.0
    if x.ndim > 1:
        x = x.mean(axis=1)
    if sr != SR:
        g = np.gcd(sr, SR)
        x = resample_poly(x, SR // g, sr // g)
    x = np.ascontiguousarray(x)
    f0, t = pw.harvest(x, SR, f0_floor=65.0, f0_ceil=600.0, frame_period=5.0)
    sp = pw.cheaptrick(x, f0, t, SR, fft_size=NFFT)
    ok = f0 > 0
    if ok.sum() < 20:
        return None
    loud = np.log(sp.mean(axis=1) + 1e-12) > np.percentile(np.log(sp.mean(axis=1)[ok] + 1e-12), 30)
    m = ok & loud
    return np.log(sp[m] + 1e-12).mean(axis=0) / 2.0 if m.any() else None   # log-Amplitude


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("folder")
    ap.add_argument("-o", default=os.path.join(os.path.dirname(__file__), "..", "villagertts", "data", "ref_envelope.json"))
    ap.add_argument("--n", type=int, default=200)
    a = ap.parse_args()
    fs = sorted(glob.glob(os.path.join(a.folder, "*.wav")))
    fs = fs[::max(1, len(fs) // a.n)]
    cs = [c for c in (curve(f) for f in fs) if c is not None]
    mean = np.mean(cs, axis=0)
    idx = np.linspace(0, len(mean) - 1, NPTS).astype(int)
    k = 6
    sm = np.convolve(np.pad(mean, k, mode="edge"), np.ones(2 * k + 1) / (2 * k + 1), mode="valid")
    out = {"sr": SR, "n_files": len(cs), "log_amp": [round(float(sm[i]), 4) for i in idx]}
    os.makedirs(os.path.dirname(a.o), exist_ok=True)
    json.dump(out, open(a.o, "w"))
    print(len(cs), "Dateien ->", a.o)


if __name__ == "__main__":
    main()
