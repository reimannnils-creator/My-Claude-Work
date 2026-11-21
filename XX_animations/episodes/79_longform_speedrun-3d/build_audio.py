"""Episode 79 (longform): "Speedrun Race - Stickman vs Player" in the 3D world, ~2:48, 16:9.  Choreography in story.py (shared with the Short, episode 80).

Run:  python3 build_audio.py   (or ./make.sh 79_longform_speedrun-3d from XX_animations/)   STAGE_NOAUDIO=1 -> only timeline.json (fast preview)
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
    s.build_audio(HERE, music=story.music(total, s), music_gain=story.MUSIC_GAIN)
print(f"total {total:.2f}s, events {len(s.events)}, sounds {len(s.sounds)}")
