"""Episode 85: Bedwars longform (picture of episode 77) with a NEW sound track: "Cowbell Phonk Rush" (BudgetPixel AI, CC BY 4.0, instrumental) looped, plus the same
vanilla sound effects; a stronger vignette is put over the finished picture afterwards (ffmpeg, no re-render, see make_version.sh).
Run: python3 build_audio.py  ->  audio/mix.wav"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
sys.path.insert(0, str(HERE.parent / "77_longform_bedwars-3d"))
import audio_lib as A  # noqa: E402
import story  # noqa: E402
from stagelib import filter_music  # noqa: E402

s = story.build()
total = s.tmap[-1][1]
loop = A.decode(HERE.parent.parent / "assets" / "music" / "bp_cowbell_phonk_rush.mp3")
x_ = A.fft_filter(loop, None, 120)
loop = loop + x_ * 0.5                                           # a bit more bass
xf = int(0.4 * A.SR)
out = loop.copy()
while len(out) < int((total + 1.0) * A.SR):                     # loop with a short cross-fade
    out = np.concatenate([out[:-xf], out[-xf:] * np.linspace(1, 0, xf) + loop[:xf] * np.linspace(0, 1, xf), loop[xf:]])
out = out[: int((total + 0.5) * A.SR)]
out *= 0.12 / (np.sqrt((out ** 2).mean()) + 1e-9)
out[: int(0.03 * A.SR)] *= np.linspace(0, 1, int(0.03 * A.SR))
v = lambda t: t - story.START                                    # noqa: E731
out = filter_music(out, [(v(story.BRK) + 0.1, v(story.REDROP) - 1.2, 0.4, 1.2), (total - 6.0, total + 1, 2.5, 0.0)], cutoff=700.0)
fo = int(2.0 * A.SR)
out[-fo:] *= np.linspace(1, 0, fo)
s.build_audio(HERE, music=out.astype(np.float32), music_gain=story.MUSIC_GAIN)
print("mix ready", total)
