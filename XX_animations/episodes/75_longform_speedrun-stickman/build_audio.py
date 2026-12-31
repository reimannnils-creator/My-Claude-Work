"""Episode 75 (longform): Minecraft speedrun stickman animation, 16:9.  Choreography lives in story.py (shared with the Short, episode 76).

Run:  python3 build_audio.py   (or ./make.sh 75_longform_speedrun-stickman from XX_animations/)   STAGE_NOAUDIO=1 -> only timeline.json (fast preview)
"""
import os
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
sys.path.insert(0, str(HERE))
import story  # noqa: E402

s = story.build()
total = s.write(HERE)
if not os.environ.get("STAGE_NOAUDIO"):
    music = story.music(total, s)
    s.build_audio(HERE, music=music, music_gain=story.MUSIC_GAIN)
print(f"total {total:.2f}s, events {len(s.events)}, sounds {len(s.sounds)}")
