"""Episode 96 (Math Bites #40): "0.000...1 with ω zeros?" - answer to @Kaksksksks017 under "0.0001 / 9.9999" (math hit #1).

Decimal places are counted 1, 2, 3, ... (positive integers); there is no place ω, so "0.000...1 with ω zeros" is not a decimal.
The numbers 10^-n tend to 0, so the best reading of 0.000...1 in the real numbers is 0. Infinitesimals exist only in other
number systems, e.g. the hyperreals.
Run:  python3 build_audio.py
"""
import pathlib
import sys
from fractions import Fraction as F

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert all(F(1, 10 ** n) < F(1, 10 ** 6) for n in range(7, 30))   # below any bound eventually -> limit 0

GAP = 0.4
SEQUENCE = [{"id": "open", "pause": 0.2}] + [{"id": f"w{i}", "voice": f"voice/w{i}.mp3", "gap": GAP} for i in range(5)] + [{"id": "w5", "voice": "voice/w5.mp3", "gap": 1.1}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
E = dict(
    big=P("w0", 0, 1), real=P("w0", 1, 1),
    row=at("w1", 0.1), pl1=P("w1", 0, 1) + 0.05, pl2=P("w1", 0, 1) + 0.3, pl3=P("w1", 0, 1) + 0.55, forever=P("w1", 1, 1),
    omega=at("w2", 0.9), nowhere=P("w2", 1, 1) + 0.3,
    s1=at("w3", 0.3), s2=P("w3", 0, 1) + 0.2, s3=P("w3", 0, 1) + 1.4, zero=P("w3", 1, 1) + 0.4,
    hyper=at("w4", 0.2), hyp2=P("w4", 0, 1),
    eq=at("w5", 0.1), team=P("w5", 0, 1), follow=P("w5", 1, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.5)
sfx(A.sfx_pop(), E["big"], 0.4)
for k in ("pl1", "pl2", "pl3"):
    sfx(A.sfx_tick(1600), E[k], 0.4)
sfx(A.sfx_whoosh(0.6, 400, 2500), E["forever"], 0.3)
sfx(A.sfx_thud(), E["omega"], 0.5); sfx(A.sfx_fall(), E["nowhere"], 0.35)
for k in ("s1", "s2", "s3"):
    sfx(A.sfx_pop(800, 400), E[k], 0.35)
sfx(A.sfx_ding(1046.5, 0.9), E["zero"], 0.4)
sfx(A.sfx_sparkle(), E["hyper"], 0.35)
sfx(A.sfx_pop(), E["eq"], 0.4); sfx(A.sfx_pop(900, 300), E["team"], 0.4); sfx(A.sfx_pop(), E["follow"], 0.4)

music = A.music_math(total + 0.6, bpm=62, seed=96)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
DUCK_SFX = 0.9
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, DUCK_SFX)
raw = mx.render(duck=0.5, duck_sfx=DUCK_SFX)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
