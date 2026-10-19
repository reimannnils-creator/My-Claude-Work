"""Fit a voice to your own reference sounds.

    python tools/fit_voice.py villager_idle1.wav villager_no1.wav ... -o meine_stimme.json
    python -m villagertts "Hallo" --voice meine_stimme.json -o out.wav

The sounds can be extracted from your game's resource pack (convert .ogg to .wav with ffmpeg).
"""

from __future__ import annotations

import argparse
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from villagertts.calibrate import CENTERS, fit_voice  # noqa: E402
from villagertts.voice import get_voice  # noqa: E402


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("wavs", nargs="+", help="Referenz-WAVs (16 bit)")
    ap.add_argument("-o", "--out", default="fitted_voice.json")
    ap.add_argument("--start", default="villager", help="Startstimme (Name oder .json)")
    ap.add_argument("--rounds", type=int, default=2)
    ap.add_argument("--maxiter", type=int, default=500)
    a = ap.parse_args()

    res = fit_voice(a.wavs, start=get_voice(a.start), rounds=a.rounds, maxiter=a.maxiter,
                    progress=lambda m: print(m, flush=True))
    res.voice.save(a.out)
    print(f"\nStimme gespeichert: {a.out}  (Restfehler {res.rms_db:.2f} dB RMS, Grundton {res.voice.base_f0:.0f} Hz)")
    print("\nBand    Ziel  Fit")
    for fc, t, g in zip(CENTERS, res.target, res.achieved):
        print(f"{fc:6.0f} {t:6.1f} {g:6.1f}")


if __name__ == "__main__":
    main()
