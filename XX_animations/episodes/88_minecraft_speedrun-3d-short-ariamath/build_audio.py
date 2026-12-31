"""Episode 88: Speedrun Short (story of episode 80) with "Aria Math" (C418) and no bass vibration. Run: python3 build_audio.py (STAGE_NOAUDIO=1 -> only timeline.json)"""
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
s.short_map(story.short_parts(s))
t_end_long = s.tmap[-1][3]
s.fade(t_end_long - 0.5, 0.5, out=True, keep=True)
s.only("short", s.events[-1])
total = s.write(HERE)
if not os.environ.get("STAGE_NOAUDIO"):
    x = A.decode(HERE.parent.parent / "assets" / "music" / "aria_math.ogg")
    seg = x[int(48.0 * A.SR): int((48.0 + total + 0.5) * A.SR)].copy()
    seg *= 0.12 / (np.sqrt((seg ** 2).mean()) + 1e-9)
    fi, fo = int(0.3 * A.SR), int(1.5 * A.SR)
    seg[:fi] *= np.linspace(0, 1, fi)
    seg[-fo:] *= np.linspace(1, 0, fo)
    s.build_audio(HERE, music=seg.astype(np.float32), music_gain=1.1)
print("short", total)
