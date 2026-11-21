"""Episode 76 (Short, 9:16): the Minecraft speedrun stickman animation of episode 75 as a ~45 s cut - cold open with the dragon, title slam, the whole run fast-forwarded
between the key moments (time map story.short_parts, the run timer ramps through it), portrait camera, vanilla sounds re-timed to the cut, Legionnaire so that its last chord
lands on the dragon's death.

Run:  python3 build_audio.py   (or ./make.sh 76_minecraft_speedrun-short from XX_animations/)   STAGE_NOAUDIO=1 -> only timeline.json (fast preview)
"""
import os
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
LONG = HERE.parent / "75_longform_speedrun-stickman"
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
