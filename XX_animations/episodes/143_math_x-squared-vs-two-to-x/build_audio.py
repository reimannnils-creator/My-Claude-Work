"""Episode 143 (clean look): x^2 versus 2^x. x = 1: 1 < 2, x = 2: 4 = 4, x = 3: 9 > 8, x = 4: 16 = 16, x = 5: 25 < 32 - the curves cross twice, 2^x wins from x = 5 on.
Voice storm, lines b0, b2..b7.
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

pairs = [(x, x * x, 2 ** x) for x in range(1, 5)]
assert [(a < b) for _, a, b in pairs] == [True, False, False, False] and [x for x, a, b in pairs if a == b] == [2, 4] and 5 * 5 == 25 and 2 ** 5 == 32 and 3 ** 2 == 9 and 2 ** 3 == 8
assert all(2 ** x > x * x for x in range(5, 200))

TXT = {
    "b0": "Which grows faster: x squared, or two to the x?",
    "b2": "At one: one versus two. Two to the x leads.",
    "b3": "At two: four and four. A tie!",
    "b4": "At three: nine versus eight. Now x squared wins!",
    "b5": "At four: sixteen and sixteen. Another tie!",
    "b6": "At five: twenty-five versus thirty-two. Two to the x wins forever.",
    "b7": "They cross twice! Did you know that? Comment below!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.3, 0.15, 0.15, 0.15, 0.15, 0.2, 1.4])]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


S = {k: cues[k]["speech"][0] for k in TXT}
E = dict(r1=wp("b2", "one versus") - 0.05, v1=wp("b2", "leads") - 0.1,
         r2=wp("b3", "four and") - 0.05, v2=wp("b3", "tie") - 0.1,
         r3=wp("b4", "nine") - 0.05, v3=wp("b4", "wins") - 0.1,
         r4=wp("b5", "sixteen") - 0.05, v4=wp("b5", "tie") - 0.1,
         r5=wp("b6", "twenty-five") - 0.05, v5=wp("b6", "Two to the x wins") + 0.1, forever=wp("b6", "forever") - 0.15,
         cross=wp("b7", "cross"), cta=wp("b7", "Did you") - 0.05)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
for i, (rk, vk, tie) in enumerate((("r1", "v1", False), ("r2", "v2", True), ("r3", "v3", False), ("r4", "v4", True), ("r5", "v5", False))):
    sfx(A.sfx_whoosh(0.5, 400, 1800, rising=True), E[rk] - 0.05, 0.14)
    for j in range(5):                                       # the bars count up
        sfx(A.sfx_tick(1200 + 90 * j + 40 * i), E[rk] + 0.1 + 0.13 * j, 0.07)
    if tie:
        sfx(A.sfx_sparkle(), E[vk], 0.4); sfx(A.sfx_ding(1318.5, 1.0), E[vk] + 0.03, 0.32)
    else:
        sfx(A.sfx_pop(), E[vk], 0.32); sfx(A.sfx_ding(1046.5 if i != 2 else 880, 0.8), E[vk] + 0.03, 0.25)
sfx(A.sfx_whoosh(0.6, 600, 2800, rising=True), E["forever"], 0.2)
sfx(A.sfx_sparkle(), E["cross"], 0.4); sfx(A.sfx_ding(1568, 1.2), E["cross"] + 0.05, 0.35)
sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=72, seed=143)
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
