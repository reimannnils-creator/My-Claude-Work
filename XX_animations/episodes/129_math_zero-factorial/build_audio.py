"""Episode 129 (neon style): What does 0! = 1 really mean? n! counts the ways to arrange n things; 3! = 6, 2! = 2, 1! = 1, and the empty arrangement is exactly one way, so 0! = 1.
Voice storm, default speed, lines a0..a5.
"""
import itertools
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert math.factorial(3) == len(list(itertools.permutations("ABC"))) == 6 and math.factorial(2) == 2 and math.factorial(1) == 1 and math.factorial(0) == len(list(itertools.permutations(""))) == 1

TXT = {
    "a0": "What does zero factorial really mean?",
    "a1": "Factorial counts the ways to arrange things.",
    "a2": "Three things can be arranged in six ways.",
    "a3": "Two things, two ways. One thing, one way.",
    "a4": "And nothing? There is exactly one way to arrange nothing: do nothing.",
    "a5": "So zero factorial is one.",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.35, 0.4, 0.4, 0.5, 0.5, 2.2])]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub, end=False):
    """time of a phrase inside a spoken line (proportional to its position in the text)"""
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
E = dict(zero=0.3, q=wp("a0", "really"),
         orbs=at("a1", 0.15), sw1=wp("a1", "counts"), sw2=wp("a1", "ways"), sw3=wp("a1", "arrange"), lab=wp("a1", "things"),
         g0=at("a2", 0.05), g1=at("a2", 0.3), g2=at("a2", 0.55), g3=at("a2", 0.8), g4=at("a2", 1.05), g5=at("a2", 1.3), f6=wp("a2", "six"),
         two=at("a3", 0.1), two_r=wp("a3", "two ways"), one=wp("a3", "One"), one_r=wp("a3", "one way."),
         frame=at("a4", 0.1), way=wp("a4", "There"), dn=wp("a4", "do nothing"), res=wp("a4", "do nothing", True) + 0.15,
         fin=at("a5", 0.5), fin1=wp("a5", "one"), cta=at("a5", 1.5))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.5)
for k in ("zero", "orbs", "lab", "g0", "g1", "g2", "g3", "g4", "g5", "two", "two_r", "one", "one_r", "frame", "way"):
    sfx(A.sfx_pop(), E[k], 0.4)
sfx(A.sfx_thud(), E["q"], 0.35)
for k in ("sw1", "sw2", "sw3"):
    sfx(A.sfx_whoosh(0.35, 400, 2600), E[k], 0.35)
sfx(A.sfx_sparkle(), E["f6"], 0.45); sfx(A.sfx_sparkle(), E["dn"], 0.5); sfx(A.sfx_ding(1046.5, 1.2), E["res"], 0.55)
sfx(A.sfx_sparkle(), E["fin"], 0.45); sfx(A.sfx_ding(1318.5, 1.6), E["fin1"], 0.5); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=78, seed=129)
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
