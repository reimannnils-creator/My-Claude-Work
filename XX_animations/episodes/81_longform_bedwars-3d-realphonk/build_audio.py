"""[REAL-PHONK version] Episode 77 (longform): Bedwars v2 "Stickmen vs Players" in the 3D world, ~2:14, 16:9.  Choreography in story.py (shared with the Short, episode 78).

Run:  python3 build_audio.py   (or ./make.sh 77_longform_bedwars-3d from XX_animations/)   STAGE_NOAUDIO=1 -> only timeline.json (fast preview)
"""
import os
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
sys.path.insert(0, str(HERE.parent / "77_longform_bedwars-3d"))
import story  # noqa: E402

import phonk  # noqa: E402

s = story.build()
total = s.tmap[-1][1]
music = None
if not os.environ.get("STAGE_NOAUDIO"):
    music = story.music(total, s, real=True)
    s.extra["pulses"] = [[round(t, 3), v] for t, v in sorted(phonk.KICKS)]       # the picture vibrates on every kick
total = s.write(HERE)
if music is not None:
    s.build_audio(HERE, music=music, music_gain=story.MUSIC_GAIN)
print(f"total {total:.2f}s, events {len(s.events)}, sounds {len(s.sounds)}")
