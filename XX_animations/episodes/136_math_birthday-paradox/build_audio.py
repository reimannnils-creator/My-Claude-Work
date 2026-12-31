"""Episode 136 (clean look, v2): the birthday paradox. P(n) = 1 - 365!/((365-n)! 365^n): 50.7 % at n = 23, 99.0 % at n = 57;
23 people form 23*22/2 = 253 pairs. Scenes: 365-day dot calendar -> the guess 183 -> 23 -> people circle with all pairs -> 57 people -> 99 %.
Voice storm, lines b0..b5 (unchanged from the first version).
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402


def P(n):
    q = 1.0
    for i in range(n):
        q *= (365 - i) / 365
    return 1 - q


assert abs(P(23) - 0.5073) < 1e-3 and abs(P(57) - 0.9901) < 1e-3 and P(22) < 0.5 and 23 * 22 // 2 == 253 and 57 * 56 // 2 == 1596 and 365 // 2 + 1 == 183

TXT = {
    "b0": "How many people do you need for a fifty-fifty chance of a shared birthday?",
    "b1": "Most people guess one hundred eighty-three. Half of three hundred sixty-five.",
    "b2": "The answer is only twenty-three.",
    "b3": "Every pair of people is one chance for a match. Twenty-three people make two hundred fifty-three pairs.",
    "b4": "With fifty-seven people, it is already ninety-nine percent.",
    "b5": "Did you guess right? Comment your number!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.35, 0.4, 0.45, 0.4, 0.45, 2.2])]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


E = dict(grid=0.3, half=wp("b0", "fifty-fifty"), guess=wp("b1", "one hundred eighty-three") - 0.1, half2=wp("b1", "Half of"),
         cross=cues["b2"]["speech"][0] - 0.1, ans=wp("b2", "twenty-three"),
         orbs=cues["b3"]["speech"][0] + 0.1, c1=cues["b3"]["speech"][0] + 1.5, pairs=wp("b3", "one chance"), form=wp("b3", "Twenty-three people"), cend=wp("b3", "pairs", True) - 0.15,
         ex=cues["b4"]["speech"][0] + 0.05, ex1=wp("b4", "ninety-nine") + 0.2, cta=cues["b5"]["speech"][0] - 0.1)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.45)
for k in range(10):                                   # the calendar builds as a wave of soft ticks
    sfx(A.sfx_tick(1100 + 55 * k), E["grid"] + 0.09 * k, 0.12)
sfx(A.sfx_pop(), E["half"], 0.4); sfx(A.sfx_pop(), E["half2"], 0.35)
for k in range(20):                                   # counting up to 183: faster ticks, rising
    sfx(A.sfx_tick(1000 + 60 * k), E["guess"] + 1.3 * (k / 20) ** 0.9, 0.11)
sfx(A.sfx_thud(0.35, 150, 50), E["cross"], 0.45)
sfx(A.sfx_whoosh(0.9, 3000, 300, rising=False), E["cross"] + 0.3, 0.18)
sfx(A.sfx_thud(0.5, 120, 40), E["ans"], 0.6); sfx(A.sfx_sparkle(), E["ans"] + 0.05, 0.3)
for i in range(23):                                   # 23 dots fly into the circle: rising pops
    sfx(A.sfx_pop(520 + 24 * i, 200), E["orbs"] + 0.03 * i + 0.3, 0.12)
sfx(A.sfx_pop(), E["c1"], 0.35)
for i in range(22):                                   # the pairs fill in: ticks that get quicker
    sfx(A.sfx_tick(1500 + 40 * i), E["pairs"] + (E["cend"] - E["pairs"]) * (i / 22) ** 0.8, 0.16)
sfx(A.sfx_ding(1318.5, 1.2), E["cend"] + 0.1, 0.35)
for i in range(34):                                   # 34 more people join: a fast rising run
    sfx(A.sfx_tick(900 + 45 * i), E["ex"] + (E["ex1"] - E["ex"]) * (i / 34) ** 0.9, 0.1)
sfx(A.sfx_sparkle(), E["ex1"], 0.4); sfx(A.sfx_ding(1568, 1.4), E["ex1"] + 0.05, 0.35)
sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=76, seed=136)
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
