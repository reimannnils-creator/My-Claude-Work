"""Episode 92 (Math Bites #38): "Solve it in 3 seconds: 6 ÷ 2(1+2)" - timeline + events + sound mix.

Wish of @Robert-molert-productions ("Guess it in less than 3 seconds"). The famous comment-war problem:
standard order of operations (÷ and × same rank, left to right): 6 ÷ 2 · 3 = 9; if 2(1+2) is read as one block
("implied multiplication first", some calculators do this): 6 ÷ 6 = 1.
Run:  python3 build_audio.py
"""
import pathlib
import sys
from fractions import Fraction as F

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert F(6) / 2 * (1 + 2) == 9 and F(6) / (2 * (1 + 2)) == 1

GAP = 0.35
SEQUENCE = [
    {"id": "open", "pause": 0.2},
    {"id": "q0", "voice": "voice/q0.mp3", "gap": 0.1},
    {"id": "count", "pause": 3.2},                       # 3 - 2 - 1
    {"id": "q1", "voice": "voice/q1.mp3", "gap": 0.4},
    {"id": "q2", "voice": "voice/q2.mp3", "gap": GAP},
    {"id": "q3", "voice": "voice/q3.mp3", "gap": GAP},
    {"id": "q4", "voice": "voice/q4.mp3", "gap": 0.4},
    {"id": "q5", "voice": "voice/q5.mp3", "gap": 0.4},
    {"id": "q6", "voice": "voice/q6.mp3", "gap": 1.1},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731

E = dict(
    count0=st["count"] + 0.1,
    # q1 "Time's up. | Did you get one, or nine?"
    up=at("q1", 0.0), opt1=at("q1", 1.05), opt9=at("q1", 1.45),
    # q2 "First the brackets: | one plus two is three."
    br=at("q2", 0.1), br3=P("q2", 0, 1) + 0.8,
    # q3 "Division and multiplication have the same rank, | so we go from left to right."
    rank=at("q3", 0.4), ltr=P("q3", 0, 1) + 0.3,
    # q4 "Six divided by two is three. | And three times three is nine."
    s1=at("q4", 0.9), s2=P("q4", 0, 1) + 0.9, nine=P("q4", 0, 1) + 1.2,
    # q5 "But some calculators say one, | because they treat | two times three as one block."
    calc=at("q5", 0.1), one=at("q5", 1.1), block=P("q5", 1, 1) + 0.6, six=P("q5", 1, 1) + 1.4,
    # q6 "So, team nine or team one? Comment below!"
    team=at("q6", 0.15), follow=at("q6", 1.4),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.2), 0.05, 0.6)                                   # the problem appears
for i in range(3):                                                     # the 3-second countdown
    sfx(A.sfx_tick(1500), E["count0"] + i, 0.9)
    sfx(A.sfx_tick(1500), E["count0"] + i + 0.5, 0.35)
sfx(A.sfx_thud(), E["up"] - 0.05, 0.6)                                 # time's up
sfx(A.sfx_pop(500, 900), E["opt1"], 0.4); sfx(A.sfx_pop(700, 1100), E["opt9"], 0.4)
sfx(A.sfx_tick(1800), E["br"] + 0.2, 0.4); sfx(A.sfx_pop(), E["br3"], 0.45)
sfx(A.sfx_ding(1046.5, 0.8), E["rank"], 0.35); sfx(A.sfx_whoosh(0.5, 400, 2500), E["ltr"], 0.35)
sfx(A.sfx_pop(), E["s1"], 0.4); sfx(A.sfx_pop(900, 300), E["s2"], 0.4)
sfx(A.sfx_sparkle(), E["nine"], 0.5)
sfx(A.sfx_tick(1300), E["calc"] + 0.1, 0.4); sfx(A.sfx_thud(0.3, 150, 60), E["one"], 0.5)
sfx(A.sfx_pop(500, 200), E["block"], 0.45); sfx(A.sfx_ding(659, 0.8), E["six"], 0.35)
sfx(A.sfx_pop(), E["team"], 0.45); sfx(A.sfx_pop(900, 300), E["team"] + 0.35, 0.45)
sfx(A.sfx_pop(), E["follow"], 0.45)

music = A.music_math(total + 0.6, bpm=72, seed=92)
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
