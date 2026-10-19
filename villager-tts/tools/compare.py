"""Compare synthesized sounds against reference recordings (needs praat-parselmouth, matplotlib).

    python tools/compare.py ambient:0=idle1.wav yes:1=yes2.wav -o compare.png

Each argument is ``event:variant=reference.wav`` or ``"some text"=reference.wav``. For every
pair the figure shows the reference above the synthesis: spectrogram, f0 (Praat) and
intensity.
"""

from __future__ import annotations

import argparse
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from villagertts import VillagerTTS  # noqa: E402
from villagertts.audio_io import read_wav  # noqa: E402


def praat_curves(x, sr):
    import parselmouth
    s = parselmouth.Sound(np.asarray(x, dtype=np.float64), sampling_frequency=sr)
    pitch = s.to_pitch_ac(time_step=0.005, pitch_floor=70, pitch_ceiling=450, very_accurate=True,
                          octave_jump_cost=0.6, voicing_threshold=0.45)
    f0 = pitch.selected_array["frequency"]
    inten = s.to_intensity(minimum_pitch=70, time_step=0.005)
    return pitch.xs(), np.where(f0 > 0, f0, np.nan), inten.xs(), inten.values[0] - inten.values[0].max()


def spectrogram(ax, x, sr, fmax):
    nfft, hop = 1024, 128
    win = np.hanning(nfft)
    xp = np.pad(x, (0, max(0, nfft - len(x))))
    n = 1 + (len(xp) - nfft) // hop
    S = np.abs(np.stack([np.fft.rfft(xp[i * hop:i * hop + nfft] * win) for i in range(n)], axis=1))
    S_db = 20 * np.log10(S + 1e-6)
    S_db = np.maximum(S_db, S_db.max() - 80)
    ax.pcolormesh(np.arange(n) * hop / sr, np.fft.rfftfreq(nfft, 1 / sr), S_db, shading="auto", cmap="magma")
    ax.set_ylim(0, fmax)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("pairs", nargs="+")
    ap.add_argument("-o", "--out", default="compare.png")
    ap.add_argument("--fmax", type=float, default=8000)
    ap.add_argument("--voice", default="villager")
    a = ap.parse_args()

    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    tts = VillagerTTS(voice=a.voice)
    n = len(a.pairs)
    fig, axes = plt.subplots(2 * n, 1, figsize=(12, 3.2 * 2 * n), squeeze=False)
    for k, pair in enumerate(a.pairs):
        spec, ref_path = pair.rsplit("=", 1)
        if ":" in spec and " " not in spec:
            ev, var = spec.split(":")
            sp = tts.event(ev, int(var))
        else:
            sp = tts.synthesize(spec)
        xr, srr = read_wav(ref_path)
        xs, srs = sp.samples.astype(float), sp.sr
        for row, (x, sr, label) in enumerate([(xr, srr, "ORIGINAL " + os.path.basename(ref_path)),
                                              (xs, srs, "SYNTH " + spec)]):
            ax = axes[2 * k + row, 0]
            spectrogram(ax, x, sr, a.fmax)
            t, f0, ti, db = praat_curves(x, sr)
            ax2 = ax.twinx()
            ax2.plot(t, f0, color="cyan", lw=2)
            ax2.set_ylim(60, 320)
            ax.set_title(f"{label}  ({len(x) / sr:.2f}s)")
        xmax = max(len(xr) / srr, len(xs) / srs)
        for row in (0, 1):
            axes[2 * k + row, 0].set_xlim(0, xmax)
    fig.tight_layout()
    fig.savefig(a.out, dpi=60)
    print("geschrieben:", a.out)


if __name__ == "__main__":
    main()
