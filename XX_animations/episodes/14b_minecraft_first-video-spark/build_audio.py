"""Episode 14 (Minecraft stickman): "My first video" - timeline + events + sound mix.

One single view, outside the hut: the door swings open, the stickman comes out of the dark doorway,
walks to the side and says "Hi! This is my first video!" ... "Hmm. What do I have to say?" ...
"Uh... follow for more?" ... "Pleeeease leave a like and a sub!"

Run:  python3 build_audio.py     (or ./make.sh 14_minecraft_first-video from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.25},
    {"id": "dooropen", "pause": 0.8},                  # the door swings open, a dark shape stands behind it
    {"id": "emerge", "pause": 1.0},                    # steps out of the doorway towards the viewer
    {"id": "walk", "pause": 0.9},                      # walks to his spot on the right
    {"id": "a1", "voice": "voice/a1.mp3", "gap": 0.3},
    {"id": "a2", "voice": "voice/a2.mp3", "gap": 0.3},
    {"id": "a3", "voice": "voice/a3.mp3", "gap": 0.3},
    {"id": "a4", "voice": "voice/a4.mp3", "gap": 0.2},
    {"id": "end", "pause": 1.2},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
pa4 = cues["a4"]["pauses"]

E = dict(
    door_open=st["dooropen"] + 0.05, emerge=st["emerge"], walk0=st["walk"], arrive=st["a1"] - 0.05,
    think=st["a2"], shrug=st["a3"], plead=st["a4"],
    follow=pa4[0][0] + 0.05 if pa4 else st["a4"] + 1.3,        # inside the pause after "Pleeeease"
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


sfx(A.sfx_pop(150, 330), E["door_open"], 0.5)           # wooden creak: rising low pop + knock
sfx(A.sfx_hit(0.7), E["door_open"] + 0.02, 0.35)
sfx(A.sfx_ding(392.0, 0.5), E["door_open"] + 0.3, 0.18)
steps(E["emerge"] + 0.1, E["walk0"] + 0.85, 0.38, 0.2)
p2 = cues["a2"]["pauses"]
sfx(A.sfx_ding(330.0, 0.6), (p2[0][0] + 0.05) if p2 else st["a2"] + 0.7, 0.2)            # a thinking note inside the pause after "Hmm"
sfx(A.sfx_pop(), E["follow"], 0.35)
sfx(A.sfx_sparkle(), cues["a4"]["speech"][1] + 0.1, 0.3)                    # little sparkle after the plea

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
