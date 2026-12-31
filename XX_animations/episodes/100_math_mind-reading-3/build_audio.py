"""Episode 100 (Math Bites #42): "I can read your mind: you got 3" - interactive trick, ~25 s.

Any number x: double (2x), add 6 (2x+6), halve (x+3), subtract x -> 3. Like ask at the reveal, comment + subscribe at the end.
Run:  python3 build_audio.py
"""
import pathlib
import sys
from fractions import Fraction as F

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert all((2 * F(x) + 6) / 2 - x == 3 for x in [-7, 0, 1, 5, 42, F(1, 3), 1000])
STEP = 1.0
SEQUENCE = [{"id": "open", "pause": 0.15}, {"id": "r0", "voice": "voice/r0.mp3", "gap": 0.8}]
SEQUENCE += [{"id": f"r{i}", "voice": f"voice/r{i}.mp3", "gap": STEP} for i in range(1, 4)]
SEQUENCE += [{"id": "r4", "voice": "voice/r4.mp3", "gap": 1.2}, {"id": "r5", "voice": "voice/r5.mp3", "gap": 0.3},
             {"id": "r6", "voice": "voice/r6.mp3", "gap": 0.3}, {"id": "r7", "voice": "voice/r7.mp3", "gap": 0.9}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
E = dict(steps=[cues[f"r{i}"]["start"] for i in range(1, 5)], reveal=at("r5", 0.05), like=P("r5", 1, 1) - 0.4,
         alg=at("r6", 0.1), alg2=P("r6", 0, 1), cmt=at("r7", 0.1), sub=P("r7", 0, 1))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 0.8), 0.05, 0.5)
for i, t0 in enumerate(E["steps"]):
    sfx(A.sfx_pop(600 + 100 * i, 300), t0, 0.45)
    for k in range(2):
        sfx(A.sfx_tick(1500), cues[f"r{i + 1}"]["end"] + 0.25 + 0.4 * k, 0.4)
sfx(A.sfx_sparkle(), E["reveal"], 0.6)
sfx(A.sfx_pop(500, 900), E["like"], 0.4)
for i in range(4):
    sfx(A.sfx_tick(1600 + 150 * i), E["alg"] + 0.5 * i, 0.3)
sfx(A.sfx_pop(), E["cmt"], 0.4); sfx(A.sfx_pop(900, 300), E["sub"], 0.4)
music = A.music_math(total + 0.6, bpm=80, seed=100)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, 0.9)
raw = mx.render(duck=0.5, duck_sfx=0.9)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
