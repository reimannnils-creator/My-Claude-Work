"""Episode 87: Bedwars Short (picture of episode 78) with the sound track of episode 85 (Cowbell Phonk Rush loop) and a stronger vignette (ffmpeg, no re-render): see make_version.sh"""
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
s.short_map(story.short_parts(s))
total = s.tmap[-1][1]
loop = A.decode(HERE.parent.parent / "assets" / "music" / "bp_cowbell_phonk_rush.mp3")
loop = loop + A.fft_filter(loop, None, 120) * 0.5
xf = int(0.4 * A.SR)
out = loop.copy()
while len(out) < int((total + 1.0) * A.SR):
    out = np.concatenate([out[:-xf], out[-xf:] * np.linspace(1, 0, xf) + loop[:xf] * np.linspace(0, 1, xf), loop[xf:]])
out = out[: int((total + 0.5) * A.SR)]
out *= 0.12 / (np.sqrt((out ** 2).mean()) + 1e-9)
out[: int(0.03 * A.SR)] *= np.linspace(0, 1, int(0.03 * A.SR))
tsf = lambda t: s.to_short(t)[0]                                  # noqa: E731
out = filter_music(out, [(tsf(story.BRK - 0.5) + 0.1, tsf(story.BRK + 3.4) - 0.5, 0.3, 0.5), (total - 3.0, total + 1, 1.5, 0.0)], cutoff=700.0)
fo = int(1.5 * A.SR)
out[-fo:] *= np.linspace(1, 0, fo)
s.build_audio(HERE, music=out.astype(np.float32), music_gain=story.MUSIC_GAIN)
print("mix ready", total)
