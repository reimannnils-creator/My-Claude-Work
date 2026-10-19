"""Spectrogram + pitch track of a WAV file (a stand-in for listening while tuning).

    python tools/spectrogram.py a.wav [b.wav ...] -o out.png
"""

from __future__ import annotations

import argparse
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from villagertts.analysis import pitch_track  # noqa: E402
from villagertts.audio_io import read_wav  # noqa: E402


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("wavs", nargs="+")
    ap.add_argument("-o", "--out", default="spectrogram.png")
    ap.add_argument("--fmax", type=float, default=6000.0)
    a = ap.parse_args()

    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    n = len(a.wavs)
    fig, axes = plt.subplots(n, 1, figsize=(13, 3.6 * n), squeeze=False)
    for ax, path in zip(axes[:, 0], a.wavs):
        x, sr = read_wav(path)
        nfft = 1024
        hop = 128
        win = np.hanning(nfft)
        frames = 1 + (len(x) - nfft) // hop if len(x) >= nfft else 1
        xp = np.pad(x, (0, max(0, nfft - len(x))))
        S = np.abs(np.stack([np.fft.rfft(xp[i * hop:i * hop + nfft] * win) for i in range(frames)], axis=1))
        S_db = 20 * np.log10(S + 1e-6)
        S_db = np.maximum(S_db, S_db.max() - 80)
        t = np.arange(frames) * hop / sr
        f = np.fft.rfftfreq(nfft, 1 / sr)
        ax.pcolormesh(t, f, S_db, shading="auto", cmap="magma")
        ax.set_ylim(0, a.fmax)
        tt, f0 = pitch_track(x, sr)
        f0p = np.where(f0 > 0, f0, np.nan)
        ax2 = ax.twinx()
        ax2.plot(tt, f0p, color="cyan", lw=1.6)
        ax2.set_ylim(60, 420)
        ax2.set_ylabel("f0 (Hz)", color="cyan")
        ax.set_title(f"{os.path.basename(path)}  ({len(x) / sr:.2f}s)")
        ax.set_ylabel("Hz")
    axes[-1, 0].set_xlabel("s")
    fig.tight_layout()
    fig.savefig(a.out, dpi=80)
    print("geschrieben:", a.out)


if __name__ == "__main__":
    main()
