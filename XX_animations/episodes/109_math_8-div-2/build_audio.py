"""Episode 109 (Math Bites #44): 8 ÷ 2(2+2) in 5 seconds (~24 s). Left to right: 8 ÷ 2 × 4 = 16; glued reading 8 ÷ (2·4) = 1.
Ask: comment team 16 / team 1 and like if you were right (no subscribe ask, asks vary).
"""
import pathlib
import sys
from fractions import Fraction as F

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert F(8) / 2 * (2 + 2) == 16 and F(8) / (2 * (2 + 2)) == 1

SEQ = [{"id": "open", "pause": 0.15}, {"id": "e0", "voice": "voice/e0.mp3", "gap": 0.1}, {"id": "count", "pause": 5.1},
       {"id": "e1", "voice": "voice/e1.mp3", "gap": 0.4}, {"id": "e2", "voice": "voice/e2.mp3", "gap": 0.35}, {"id": "e3", "voice": "voice/e3.mp3", "gap": 0.4},
       {"id": "e4", "voice": "voice/e4.mp3", "gap": 0.4}, {"id": "e5", "voice": "voice/e5.mp3", "gap": 1.0}]
cues, total, clips = A.build_timeline(HERE, SEQ)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
E = dict(count0=cues["count"]["start"] + 0.05, up=at("e1", 0.0), br=at("e2", 0.1), br4=P("e2", 0, 1) + 0.2, ltr=at("e3", 0.1), div=P("e3", 0, 1) + 1.0, r16=P("e3", 2, 1),
         calc=at("e4", 0.1), one=P("e4", 0, 1) + 0.3, team=at("e5", 0.1), like=P("e5", 2, 1))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.5)
for i in range(5):
    sfx(A.sfx_tick(1500), E["count0"] + i, 0.9)
sfx(A.sfx_thud(), E["up"] - 0.05, 0.6); sfx(A.sfx_pop(), E["br"], 0.4); sfx(A.sfx_pop(900, 300), E["br4"], 0.4)
sfx(A.sfx_whoosh(0.5, 400, 2500), E["ltr"], 0.35); sfx(A.sfx_pop(), E["div"], 0.4); sfx(A.sfx_sparkle(), E["r16"], 0.5)
sfx(A.sfx_tick(1300), E["calc"] + 0.1, 0.4); sfx(A.sfx_thud(0.3, 150, 60), E["one"], 0.5)
sfx(A.sfx_pop(), E["team"], 0.4); sfx(A.sfx_pop(500, 900), E["like"], 0.4)
music = A.music_math(total + 0.6, bpm=74, seed=109)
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
