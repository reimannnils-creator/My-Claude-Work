"""Measurement helper for the B2 stems: RMS per bar, octave-band tilt, clipping, spectrogram PNG.

    python b2_check.py <wav> [--png out.png] [--t0 s] [--t1 s] [--bars]
"""
import argparse
import sys
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import welch, spectrogram

sys.path.insert(0, str(Path(__file__).parent))
import structure as S

BANDS = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]


def band_levels(x, sr):
    m = x.mean(axis=1) if x.ndim == 2 else x
    f, p = welch(m, sr, nperseg=8192)
    out = []
    for c in BANDS:
        sel = (f >= c / 2 ** .5) & (f < c * 2 ** .5)
        out.append(10 * np.log10(p[sel].sum() + 1e-20))
    out = np.array(out)
    return out - out[4]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("wav")
    ap.add_argument("--png")
    ap.add_argument("--t0", type=float, default=0.0)
    ap.add_argument("--t1", type=float, default=None)
    ap.add_argument("--bars", action="store_true")
    ap.add_argument("--bar0", type=int, default=0, help="bar number of the first sample (previews)")
    a = ap.parse_args()
    sr, x = wavfile.read(a.wav)
    x = x.astype(np.float64)
    i0 = int(a.t0 * sr)
    i1 = len(x) if a.t1 is None else int(a.t1 * sr)
    x = x[i0:i1]
    rms = np.sqrt(np.mean(x ** 2))
    print(f"len {len(x) / sr:.1f}s peak {np.abs(x).max():.3f} rms {rms:.4f} ({20 * np.log10(rms + 1e-12):.1f} dBFS) "
          f"clipped samples(>0.99): {int((np.abs(x) > .99).sum())}")
    if x.ndim == 2:
        l, r = x[:, 0], x[:, 1]
        c = np.corrcoef(l, r)[0, 1] if l.std() > 0 and r.std() > 0 else 1
        side = (l - r) / 2
        mid = (l + r) / 2
        print(f"L/R correlation {c:.2f}  side/mid rms {20 * np.log10((side.std() + 1e-9) / (mid.std() + 1e-9)):.1f} dB")
    bl = band_levels(x, sr)
    print("band tilt vs 1k (dB): " + "  ".join(f"{b}:{v:+.1f}" for b, v in zip(BANDS, bl)))
    mono = x.mean(axis=1)
    f, p = welch(mono, sr, nperseg=16384)
    lo = 10 * np.log10(p[f < 35].sum() / p.sum() + 1e-20)
    lo120 = 10 * np.log10(p[f < 120].sum() / p.sum() + 1e-20)
    print(f"energy below 35 Hz {lo:.1f} dB, below 120 Hz {lo120:.1f} dB (relative to total)")
    if a.bars:
        nb = int(len(x) / sr / S.BAR)
        tl = S.timeline()
        for k in range(nb):
            seg = x[int(k * S.BAR * sr):int((k + 1) * S.BAR * sr)]
            bar = a.bar0 + k + int(a.t0 / S.BAR)
            nm = f"{tl[bar]['section']}.{tl[bar]['k']} {tl[bar]['chord']}" if bar < len(tl) else "tail"
            r = np.sqrt(np.mean(seg ** 2))
            print(f"bar {bar:2d} {nm:12s} rms {20 * np.log10(r + 1e-12):6.1f} dB  peak {np.abs(seg).max():.3f}")
    if a.png:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        ff, tt, sxx = spectrogram(mono, sr, nperseg=4096, noverlap=3072)
        fig, ax = plt.subplots(figsize=(14, 5))
        ax.pcolormesh(tt + a.t0, ff, 10 * np.log10(sxx + 1e-14), vmin=-120, vmax=-50, shading="auto", cmap="magma")
        ax.set_yscale("symlog", linthresh=500)
        ax.set_ylim(40, 16000)
        ax.set_xlabel("s")
        ax.set_ylabel("Hz")
        ax.set_title(Path(a.wav).name)
        fig.tight_layout()
        fig.savefig(a.png, dpi=70)


if __name__ == "__main__":
    main()
