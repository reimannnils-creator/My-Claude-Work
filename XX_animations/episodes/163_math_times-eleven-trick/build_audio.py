"""Episode 163 (clean look): multiply a two-digit number by 11: split the digits, put their sum in the middle (carry if it is 10 or more). 23 x 11 = 253, 78 x 11 = 858.
Voice storm, lines b0..b6.
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert 23 * 11 == 253 and 78 * 11 == 858 and 45 * 11 == 495 and 7 + 8 == 15 and 2 + 3 == 5
TXT = {
    "b0": "Multiply by eleven in your head. Twenty-three times eleven.",
    "b1": "Split the digits: two and three.",
    "b2": "Add them: two plus three is five.",
    "b3": "Put the five in the middle. Two hundred fifty-three!",
    "b4": "Seventy-eight times eleven. Seven plus eight is fifteen.",
    "b5": "Write the five, carry the one. Eight hundred fifty-eight!",
    "b6": "Now you try: forty-five times eleven? Comment your answer!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.3, 0.3, 0.3, 0.5, 0.3, 0.5, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


S = {k: cues[k]["speech"][0] for k in TXT}
E = dict(inA=wp("b0", "Twenty-three") - 0.1, splitA=wp("b1", "two and"), sumA=wp("b2", "two plus"), dropA=wp("b3", "Put"), doneA=wp("b3", "Two hundred"),
         inB=S["b4"] - 0.1, splitB=S["b4"] + 0.9, sumB=wp("b4", "Seven plus"), dropB=wp("b5", "Write") + 0.05, carryB=wp("b5", "carry"), doneB=wp("b5", "Eight hundred"),
         inC=S["b6"] - 0.1, cta=wp("b6", "Comment"))
E["outA"] = E["inB"] + 0.2
E["outB"] = E["inC"] + 0.2
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)

def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
for k in ("A", "B"):
    sfx(A.sfx_whoosh(0.35, 500, 1800, rising=True), E["in" + k], 0.15)
    sfx(A.sfx_whoosh(0.3, 800, 2200, rising=True), E["split" + k], 0.15)
    sfx(A.sfx_pop(), E["sum" + k], 0.3)
    sfx(A.sfx_whoosh(0.3, 2000, 600, rising=False), E["drop" + k], 0.2); sfx(A.sfx_thud(), E["drop" + k] + 0.45, 0.25)
    sfx(A.sfx_sparkle(), E["done" + k], 0.4); sfx(A.sfx_ding(1568, 1.2), E["done" + k] + 0.03, 0.35)
sfx(A.sfx_pop(), E["carryB"] + 0.4, 0.3)
sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=72, seed=163)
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
