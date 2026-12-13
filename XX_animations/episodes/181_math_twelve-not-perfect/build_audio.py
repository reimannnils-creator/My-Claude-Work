"""Episode 181 (clean look): answer to 171: 12 is not perfect (1+2+3+4+6 = 16); list 6, 28, 496; question: is 30 perfect (no: 42).
Voice storm, lines p0..p4.
"""


import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert 1 + 2 + 3 + 4 + 6 == 16 and sum(d for d in range(1, 30) if 30 % d == 0) == 42
TXT = {
    "p0": "You voted no: twelve is not perfect.",
    "p1": "Its divisors are one, two, three, four, and six.",
    "p2": "They add up to sixteen, not twelve!",
    "p3": "Perfect numbers are rare: six, twenty-eight, four hundred ninety-six.",
    "p4": "Is thirty a perfect number? Comment yes or no!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.5, 0.3, 0.5, 0.6, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)

def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


S = {k: cues[k]["speech"][0] for k in TXT}
S1 = {k: cues[k]["speech"][1] for k in TXT}
E = dict(q0=S["p0"], c1=wp("p1", "one"), c2=wp("p1", "two"), c3=wp("p1", "three"), c4=wp("p1", "four"), c6=wp("p1", "six"), sum=S["p2"], six=wp("p2", "sixteen"), list=S["p3"], l28=wp("p3", "twenty-eight"), l496=wp("p3", "four hundred"), q=S["p4"], cta=wp("p4", "Comment"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)

def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
for k in ("c1", "c2", "c3", "c4", "c6", "l28", "l496"):
    sfx(A.sfx_pop(600, 200), E[k], 0.22)
sfx(A.sfx_whoosh(0.4, 500, 1800, rising=True), E["sum"] - 0.1, 0.15); sfx(A.sfx_thud(), E["six"], 0.25)
sfx(A.sfx_pop(), E["q"], 0.25); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=72, seed=181)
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
