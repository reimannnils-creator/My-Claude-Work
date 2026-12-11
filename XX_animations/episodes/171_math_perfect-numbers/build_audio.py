"""Episode 171 (clean look): perfect numbers 6 = 1+2+3 and 28 = 1+2+4+7+14, then 496 and 8128; question: is 12 perfect (no, 1+2+3+4+6 = 16).
Voice storm, lines p0..p6.
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert 1 + 2 + 3 == 6 and 1 + 2 + 4 + 7 + 14 == 28 and 1 + 2 + 3 + 4 + 6 == 16
TXT = {
    "p0": "Six is a perfect number. Why?",
    "p1": "Its divisors are one, two, and three.",
    "p2": "Add them: one plus two plus three is six!",
    "p3": "The next perfect number is twenty-eight.",
    "p4": "One, two, four, seven, fourteen. They add up to twenty-eight!",
    "p5": "Then come four hundred ninety-six, and eight thousand one hundred twenty-eight.",
    "p6": "Is twelve a perfect number? Comment yes or no!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.4, 0.3, 0.5, 0.4, 0.6, 0.6, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)

def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


S = {k: cues[k]["speech"][0] for k in TXT}
S1 = {k: cues[k]["speech"][1] for k in TXT}
E = dict(six=S["p0"], div=S["p1"], c1=wp("p1", "one"), c2=wp("p1", "two"), c3=wp("p1", "three"), sum=S["p2"], eq=wp("p2", "is six"),
         n28=S["p3"], d28=S["p4"], a1=wp("p4", "One"), a2=wp("p4", "two"), a4=wp("p4", "four"), a7=wp("p4", "seven"), a14=wp("p4", "fourteen"), add=wp("p4", "They add"),
         list=S["p5"], l496=wp("p5", "four hundred"), l8128=wp("p5", "eight thousand"), q=S["p6"], cta=wp("p6", "Comment"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)

def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
for k in ("c1", "c2", "c3", "a1", "a2", "a4", "a7", "a14"):
    sfx(A.sfx_pop(600 + 40 * len(k), 200), E[k], 0.22)
sfx(A.sfx_whoosh(0.4, 500, 1800, rising=True), E["sum"] - 0.1, 0.15); sfx(A.sfx_sparkle(), E["eq"], 0.35)
sfx(A.sfx_whoosh(0.4, 500, 1800, rising=True), E["n28"] - 0.1, 0.15)
sfx(A.sfx_whoosh(0.4, 500, 1800, rising=True), E["add"] - 0.1, 0.15); sfx(A.sfx_sparkle(), E["add"] + 0.5, 0.35)
sfx(A.sfx_pop(), E["l496"], 0.25); sfx(A.sfx_pop(800, 200), E["l8128"], 0.25)
sfx(A.sfx_pop(), E["q"], 0.25); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=72, seed=171)
music *= 0.022 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, 0.9)
raw = mx.render(duck=0.5, duck_sfx=0.9)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "raw.wav" if False else HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
