"""Episode 127 (Math Bites #51): "Half of 2 + 2 = ?" in 3 seconds. Strict order of operations: (1/2 x 2) + 2 = 3; the other reading half of (2+2) = 2.
Ask: comment team 3 / team 2, subscribe. Voice storm (no tempo change needed, ~14 chars/s).
"""
import pathlib
import sys
from fractions import Fraction as F

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert F(1, 2) * 2 + 2 == 3 and F(1, 2) * (2 + 2) == 2

SEQ = [{"id": "open", "pause": 0.15}, {"id": "h0", "voice": "voice/h0.mp3", "gap": 0.1}, {"id": "count", "pause": 3.1},
       {"id": "h1", "voice": "voice/h1.mp3", "gap": 0.4}, {"id": "h2", "voice": "voice/h2.mp3", "gap": 0.4}, {"id": "h3", "voice": "voice/h3.mp3", "gap": 0.4},
       {"id": "h4", "voice": "voice/h4.mp3", "gap": 1.0}]
cues, total, clips = A.build_timeline(HERE, SEQ)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
E = dict(count0=cues["count"]["start"] + 0.05, up=cues["count"]["end"] - 0.05, a3=at("h1", 1.2), b3=at("h1", 3.3), r3=at("h1", 4.3),
         a2=at("h2", 1.2), b2=at("h2", 3.5), r2=at("h2", 4.4), s3=at("h3", 0.4), w=at("h3", 3.4), team=at("h4", 0.1), cmt=at("h4", 1.5), sub=at("h4", 3.1))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.5)
for i in range(3):
    sfx(A.sfx_tick(1500), E["count0"] + i, 0.9)
sfx(A.sfx_thud(), E["up"], 0.6)
for k in ("a3", "b3", "a2", "b2", "w"):
    sfx(A.sfx_pop(), E[k], 0.4)
sfx(A.sfx_sparkle(), E["r3"], 0.5); sfx(A.sfx_thud(0.3, 150, 60), E["r2"], 0.5); sfx(A.sfx_sparkle(), E["s3"] + 0.3, 0.45)
sfx(A.sfx_pop(), E["team"], 0.4); sfx(A.sfx_pop(), E["cmt"], 0.4); sfx(A.sfx_pop(900, 300), E["sub"], 0.4)
music = A.music_math(total + 0.6, bpm=74, seed=127)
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
