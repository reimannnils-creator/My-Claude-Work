"""Plot the long-term spectrum of reference WAVs against the synthesized voice.

    python tools/ltas_plot.py ref1.wav ref2.wav ... -o ltas.png
"""

from __future__ import annotations

import argparse
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from villagertts import VillagerTTS  # noqa: E402
from villagertts.audio_io import read_wav  # noqa: E402
from villagertts.calibrate import CENTERS, ltas_bands  # noqa: E402
from villagertts.events import EVENT_LIST, VARIANTS  # noqa: E402

TEXT = "Hallo Reisender! Ich habe frische Smaragde für dich. Möchtest du handeln?"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("wavs", nargs="+")
    ap.add_argument("-o", "--out", default="ltas.png")
    ap.add_argument("--voice", default="villager")
    a = ap.parse_args()

    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    refs = []
    for p in a.wavs:
        x, sr = read_wav(p)
        refs.append(ltas_bands(x, sr, nfft=4096 if sr >= 32000 else 2048))
    mean = np.mean(refs, axis=0)

    tts = VillagerTTS(voice=a.voice)
    ev = np.mean([ltas_bands(tts.event(e, v).samples.astype(float), tts.sr, nfft=4096)
                  for e in EVENT_LIST if e != "celebrate" for v in range(VARIANTS[e])], axis=0)
    txt = ltas_bands(tts.synthesize(TEXT).samples.astype(float), tts.sr, nfft=4096)

    fig, ax = plt.subplots(figsize=(10, 5))
    for L in refs:
        ax.semilogx(CENTERS, L, color="0.8", lw=0.8)
    ax.semilogx(CENTERS, mean, "k", lw=2.5, label=f"Referenz ({len(refs)} Sounds, Mittel)")
    ax.semilogx(CENTERS, ev, "tab:red", lw=2, label="Synthese: Geräusche (Mittel)")
    ax.semilogx(CENTERS, txt, "tab:blue", lw=2, ls="--", label="Synthese: Text-Satz")
    ax.set_ylim(-45, 15)
    ax.set_xlim(70, 9000)
    ax.grid(alpha=0.3, which="both")
    ax.legend(loc="lower left")
    ax.set_xlabel("Frequenz (Hz)")
    ax.set_ylabel("Pegel (dB, relativ zu 0,5-2 kHz)")
    ax.set_title("Langzeitspektrum: Referenz vs. Synthese")
    fig.tight_layout()
    fig.savefig(a.out, dpi=80)
    m = CENTERS > 75
    print(f"RMS-Abweichung Geräusche: {np.sqrt(np.mean((ev - mean)[m] ** 2)):.1f} dB, "
          f"Text: {np.sqrt(np.mean((txt - mean)[m] ** 2)):.1f} dB -> {a.out}")


if __name__ == "__main__":
    main()
