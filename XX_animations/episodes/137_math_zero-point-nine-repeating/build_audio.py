"""Episode 137 (clean look, v2): is 0.999... = 1? Scenes: two infinite decimals (0.999... vs 1.000...) -> a unit bar in thirds, 1/3 = 0.333...
-> times 3: the digits flip 3 -> 9, the bar fills -> 3/3 = 1 -> the gap 1 - 0.99..9 = 10^-n shrinks to zero (dots merge, zeros stream, "= 0").
Voice storm, lines z0..z5 (unchanged from the first version).
"""
import pathlib
import sys
from fractions import Fraction

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert Fraction(1, 3) * 3 == 1 and all(1 - sum(Fraction(9, 10 ** k) for k in range(1, n + 1)) == Fraction(1, 10 ** n) for n in range(1, 8))

TXT = {
    "z0": "Is zero point nine nine nine, repeating, equal to one?",
    "z1": "One third is zero point three three three, repeating.",
    "z2": "Multiply by three. Three thirds is zero point nine nine nine, repeating.",
    "z3": "But three thirds is exactly one.",
    "z4": "There is no gap between them. The difference is zero.",
    "z5": "Did that convince you? Comment yes or no!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.4, 0.4, 0.5, 0.45, 0.45, 2.2])]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


S = {k: cues[k]["speech"][0] for k in TXT}
E = dict(a0=S["z0"] + 0.4, eq=wp("z0", "equal"), r2=S["z0"] + 1.4,
         s1=S["z1"], cell1=S["z1"] + 0.15, d3=wp("z1", "zero point three"),
         x3=wp("z2", "Multiply"), cell2=wp("z2", "Multiply") + 0.45, cell3=wp("z2", "Multiply") + 0.8, flipN=wp("z2", "Three thirds"), nines=wp("z2", "zero point nine"),
         close=S["z3"] - 0.05, eqf=wp("z3", "exactly"),
         line=S["z4"] - 0.1, gap0=S["z4"] + 0.15, diff=wp("z4", "The difference") - 0.1, zero=wp("z4", "zero") + 0.05, cta=S["z5"] - 0.1)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.45)
for i in range(11):                                   # the nines stream in
    sfx(A.sfx_tick(1500 + 35 * i), E["a0"] + i / 8, 0.1)
sfx(A.sfx_pop(), E["eq"], 0.4)
for i in range(7):                                    # the zeros of 1.000... (lower, softer)
    sfx(A.sfx_tick(900), E["r2"] + 0.2 + i / 8, 0.07)
sfx(A.sfx_pop(), E["cell1"], 0.35); sfx(A.sfx_ding(1046.5, 0.8), E["cell1"] + 0.05, 0.25)
for i in range(11):                                   # the threes
    sfx(A.sfx_tick(1300 + 30 * i), E["d3"] + i / 8, 0.09)
sfx(A.sfx_pop(900, 300), E["x3"], 0.45)
sfx(A.sfx_ding(1318.5, 0.8), E["cell2"], 0.28); sfx(A.sfx_ding(1568, 0.9), E["cell3"], 0.3)
sfx(A.sfx_pop(), E["flipN"], 0.35)
for i in range(11):                                   # the digits flip 3 -> 9 one after another
    sfx(A.sfx_tick(1700 + 60 * i), E["nines"] + 0.07 * i, 0.13)
sfx(A.sfx_whoosh(0.5, 400, 2500, rising=True), E["close"], 0.2)
sfx(A.sfx_sparkle(), E["eqf"], 0.4); sfx(A.sfx_ding(1318.5, 1.4), E["eqf"] + 0.05, 0.4)
for i in range(6):                                    # the gap shrinks: six ticks, each lower and quieter
    sfx(A.sfx_tick(2400 - 280 * i), E["gap0"] + 0.3 * i, 0.5 - 0.05 * i)
for i in range(8):
    sfx(A.sfx_tick(800), E["diff"] + 0.12 * i, 0.06)
sfx(A.sfx_sparkle(), E["zero"], 0.45); sfx(A.sfx_ding(1568, 1.4), E["zero"] + 0.05, 0.4)
sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=72, seed=137)
music *= 0.022 / (np.sqrt((music ** 2).mean()) + 1e-9)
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
