"""Episode 86: Speedrun longform (story of episode 79) with the Minecraft music "Aria Math" (C418) under the vanilla sound effects. No bass vibration (calm music).
Run: python3 build_audio.py   (STAGE_NOAUDIO=1 -> only timeline.json)   Music: assets/music/aria_math.ogg (see pipeline/download_music.sh)"""
import os
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
sys.path.insert(0, str(HERE.parent / "79_longform_speedrun-3d"))
import audio_lib as A  # noqa: E402
import story  # noqa: E402

s = story.build()
total = s.tmap[-1][1]
total = s.write(HERE)
if not os.environ.get("STAGE_NOAUDIO"):
    x = A.decode(HERE.parent.parent / "assets" / "music" / "aria_math.ogg")
    start = 48.0                                                      # skips the very quiet intro of the piece; the calm part around 150 s falls under the dragon fight
    seg = x[int(start * A.SR): int((start + total + 0.5) * A.SR)].copy()
    seg *= 0.12 / (np.sqrt((seg ** 2).mean()) + 1e-9)
    fi, fo = int(0.5 * A.SR), int(2.5 * A.SR)
    seg[:fi] *= np.linspace(0, 1, fi)
    seg[-fo:] *= np.linspace(1, 0, fo)
    s.build_audio(HERE, music=seg.astype(np.float32), music_gain=1.1)
print("total", total)
