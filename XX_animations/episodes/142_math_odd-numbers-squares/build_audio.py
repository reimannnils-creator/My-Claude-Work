"""Episode 142 (clean look): the first n odd numbers add up to n^2 - 1 + 3 = 4, +5 = 9, +7 = 16, +9 = 25, ten odd numbers = 100. Dots fly into L-shaped layers.
Voice storm, lines a0..a7.
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert all(sum(2 * i + 1 for i in range(n)) == n * n for n in range(1, 30)) and sum(range(1, 20, 2)) == 100 and 1 + 3 == 4 and 4 + 5 == 9 and 9 + 7 == 16 and 16 + 9 == 25

TXT = {
    "a0": "Add up the odd numbers. What do you get?",
    "a1": "One plus three is four.",
    "a2": "Plus five is nine.",
    "a3": "Plus seven is sixteen. Squares, every time!",
    "a4": "Each odd number wraps a new layer around the square.",
    "a5": "Five layers make five times five. Twenty-five.",
    "a6": "So ten odd numbers add up to exactly one hundred.",
    "a7": "Did you know that? Comment below!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.35, 0.3, 0.3, 0.4, 0.4, 0.4, 0.4, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


S = {k: cues[k]["speech"][0] for k in TXT}
E = dict(l1=S["a0"] + 1.0, l2=wp("a1", "three") - 0.1, s2=wp("a1", "four"), l3=wp("a2", "five") - 0.1, s3=wp("a2", "nine"),
         l4=wp("a3", "seven") - 0.1, s4=wp("a3", "sixteen"), sq=wp("a3", "Squares"), l5=wp("a4", "wraps") - 0.15,
         s5=wp("a5", "Twenty"), hl=S["a5"] + 0.15, big=S["a6"] - 0.15)
E.update(l6=E["big"] + 1.0, l7=E["big"] + 1.38, l8=E["big"] + 1.76, l9=E["big"] + 2.14, l10=E["big"] + 2.52, form=wp("a6", "exactly") + 0.9, cta=S["a7"] - 0.1)
E["form"] = max(E["form"], E["l10"] + 0.7)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
LAY = [E["l1"], E["l2"], E["l3"], E["l4"], E["l5"], E["l6"], E["l7"], E["l8"], E["l9"], E["l10"]]
for k, t0 in enumerate(LAY, start=1):
    sfx(A.sfx_whoosh(0.35, 500, 1800, rising=True), t0 - 0.05, 0.12)
    for idx in range(0, 2 * k - 1, 1 if k <= 5 else 2):    # dots arrive one by one
        sfx(A.sfx_tick(1300 + 40 * k + 25 * idx), t0 + 0.28 + idx * (0.06 if k <= 5 else 0.035), 0.07)
for t0, f in ((E["s2"], 988), (E["s3"], 1175), (E["s4"], 1319), (E["s5"], 1568)):
    sfx(A.sfx_pop(), t0, 0.3); sfx(A.sfx_ding(f, 0.8), t0 + 0.03, 0.28)
sfx(A.sfx_sparkle(), E["sq"], 0.4)
for k in range(5):                                         # green sweep through the five layers
    sfx(A.sfx_tick(1500 + 160 * k), E["hl"] + 0.4 * k, 0.1)
for i, t0 in enumerate((E["l6"], E["l7"], E["l8"], E["l9"], E["l10"])):
    sfx(A.sfx_pop(), t0 + 0.3, 0.18)
sfx(A.sfx_sparkle(), E["form"], 0.45); sfx(A.sfx_ding(1568, 1.4), E["form"] + 0.05, 0.4)
sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=72, seed=142)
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
