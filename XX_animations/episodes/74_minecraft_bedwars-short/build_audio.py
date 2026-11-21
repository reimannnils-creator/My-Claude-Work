"""Episode 74 (Short, 9:16): the Bedwars stickman animation of episode 73 as a ~40 s cut - cold open with the TNT blast, title slam, the whole game sped up between
the key moments (time map from story.short_parts), narrower portrait camera, vanilla sounds re-timed to the cut, Hunted so that the last chord lands on VICTORY.

Run:  python3 build_audio.py   (or ./make.sh 74_minecraft_bedwars-short from XX_animations/)   STAGE_NOAUDIO=1 -> only timeline.json (fast preview)
"""
import os
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
LONG = HERE.parent / "73_longform_bedwars-stickman"
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
sys.path.insert(0, str(LONG))
import story  # noqa: E402

s = story.build()
dur = s.short_map(story.short_parts(s))
t_end_long = s.tmap[-1][3]
s.fade(t_end_long - 0.5, 0.5, out=True, keep=True)
s.only("short", s.events[-1])
total = s.write(HERE)
if not os.environ.get("STAGE_NOAUDIO"):
    s.build_audio(HERE, music=story.music_short(total, s), music_gain=story.MUSIC_GAIN)
print(f"short {total:.2f}s, events {len(s.events)}, sounds {len(s.sounds)}")
