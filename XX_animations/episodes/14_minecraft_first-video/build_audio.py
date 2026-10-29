"""Episode 14 (Minecraft stickman): "My first video" - timeline + events + sound mix.

The stickman walks up to an oak door, opens it, steps through, comes out inside a room and says
"Hi! This is my first video!" ... "Hmm. What do I have to say?" ... "Uh... follow for more?"

Run:  python3 build_audio.py     (or ./make.sh 14_minecraft_first-video from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.3},
    {"id": "walk", "pause": 2.2},                      # walks up to the door
    {"id": "dooropen", "pause": 0.55},                 # reaches out, the door swings open
    {"id": "enter", "pause": 1.0},                     # steps through (shrinks into the doorway)
    {"id": "emerge", "pause": 1.9},                    # hard cut: inside, comes out of the door and walks to the middle
    {"id": "a1", "voice": "voice/a1.mp3", "gap": 0.35},
    {"id": "a2", "voice": "voice/a2.mp3", "gap": 0.45},
    {"id": "a3", "voice": "voice/a3.mp3", "gap": 0.2},
    {"id": "end", "pause": 1.1},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}

E = dict(
    walk0=st["walk"], walk1=st["dooropen"], door_open=st["dooropen"] + 0.08, enter=st["enter"], cut=st["emerge"],
    emerge_walk=st["emerge"] + 0.55, arrive=st["a1"] - 0.05,
    think=st["a2"], follow=cues["a3"]["pauses"][0][1] if cues["a3"]["pauses"] else st["a3"] + 0.7,
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


def steps(t0, t1, every=0.36, g=0.22):
    t = t0 + 0.1
    while t < t1:
        sfx(A.sfx_thud(0.1, 150, 80), t, g)
        t += every


steps(E["walk0"], E["walk1"] - 0.1)
sfx(A.sfx_pop(150, 330), E["door_open"], 0.5)           # wooden creak: rising low pop + knock
sfx(A.sfx_hit(0.7), E["door_open"] + 0.02, 0.35)
sfx(A.sfx_ding(392.0, 0.5), E["door_open"] + 0.25, 0.18)
steps(E["enter"] + 0.1, E["enter"] + 0.8, 0.4, 0.15)
sfx(A.sfx_thud(0.25, 120, 55), E["cut"], 0.55)           # the door closes behind him
steps(E["emerge_walk"], E["arrive"], 0.36, 0.22)
sfx(A.sfx_ding(330.0, 0.6), cues["a2"]["pauses"][0][1] + st["a2"] if cues["a2"]["pauses"] else st["a2"] + 0.7, 0.2)   # a thinking note inside the pause
sfx(A.sfx_pop(), E["follow"], 0.35)

music = A.music_minecraft(total + 0.6, bpm=96, seed=14)
music *= 0.022 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
DUCK_SFX = 0.8
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, DUCK_SFX)
raw = mx.render(duck=0.55, duck_sfx=DUCK_SFX)
A.export_stems(mx, HERE / "work" / "stems")

(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
