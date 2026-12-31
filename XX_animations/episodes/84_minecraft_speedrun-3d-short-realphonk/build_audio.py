"""[REAL-PHONK version] Episode 80 (Short, 9:16): the speedrun race of episode 79 as a ~60 s cut - cold open with the last bed bomb, title, the run sped up
between the key moments (time map story.short_parts), narrower portrait camera, sounds re-timed to the cut, the groove starts on the title.

Run:  python3 build_audio.py   (or ./make.sh 80_minecraft_speedrun-3d-short from XX_animations/)   STAGE_NOAUDIO=1 -> only timeline.json (fast preview)
"""
import os
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
LONG = HERE.parent / "79_longform_speedrun-3d"
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
sys.path.insert(0, str(LONG))
import story  # noqa: E402

s = story.build()
dur = s.short_map(story.short_parts(s))
t_end_long = s.tmap[-1][3]
s.fade(t_end_long - 0.5, 0.5, out=True, keep=True)
s.only("short", s.events[-1])
import phonk  # noqa: E402

total = s.tmap[-1][1]
music = None
if not os.environ.get("STAGE_NOAUDIO"):
    music = story.music_short(total, s, real=True)
    s.extra["pulses"] = [[round(t, 3), v] for t, v in sorted(phonk.KICKS)]
total = s.write(HERE)
if music is not None:
    s.build_audio(HERE, music=music, music_gain=story.MUSIC_GAIN)
print(f"short {total:.2f}s, events {len(s.events)}, sounds {len(s.sounds)}")
