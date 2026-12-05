"""Episode 137 (neon style): is 0.999... = 1? 1/3 = 0.333..., times 3 gives 3/3 = 0.999... = 1; the gap 1 - 0.99..9 = 10^-n shrinks to 0.
Voice storm, lines z0..z5.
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


E = dict(q=0.3, eq=wp("z0", "equal"), r1=cues["z1"]["speech"][0] + 0.05, third=wp("z1", "zero point three"), x3=wp("z2", "Multiply"),
         r2=wp("z2", "Three thirds"), nines=wp("z2", "zero point nine"), r3=wp("z3", "exactly"), one=wp("z3", "one", True) - 0.5,
         line=cues["z4"]["speech"][0] - 0.2, gap0=wp("z4", "There is no gap"), gap1=wp("z4", "between"), diff=wp("z4", "The difference"), zero=wp("z4", "zero"),
         cta=cues["z5"]["speech"][0] - 0.1)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.5)
for k in ("q", "eq", "r1", "x3", "r2", "r3", "diff"):
    sfx(A.sfx_pop(), E[k], 0.4)
# the gap shrinks: six ticks, each lower and quieter, then the two dots snap together
for i in range(6):
    sfx(A.sfx_tick(2400 - 280 * i), E["gap0"] + 0.34 * i, 0.5 - 0.05 * i)
sfx(A.sfx_whoosh(0.5, 3000, 300, rising=False), E["gap0"] + 1.9, 0.25)
sfx(A.sfx_sparkle(), E["zero"], 0.45); sfx(A.sfx_ding(1318.5, 1.6), E["zero"] + 0.1, 0.45); sfx(A.sfx_ding(1568, 1.4), E["one"], 0.3)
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
