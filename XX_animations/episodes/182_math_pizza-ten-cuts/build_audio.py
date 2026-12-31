"""Episode 182 (clean look): answer to 172: 10 cuts = 10*11/2 + 1 = 56; question: 20 cuts (211).
Voice storm, lines c0..c4.
"""


import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert 10 * 11 // 2 + 1 == 56 and 20 * 21 // 2 + 1 == 211
TXT = {
    "c0": "You asked: how many pizza pieces with ten cuts?",
    "c1": "Use n times n plus one, divided by two, plus one.",
    "c2": "Ten times eleven is one hundred ten. Half of that is fifty-five. Plus one is fifty-six!",
    "c3": "Ten cuts: fifty-six pieces.",
    "c4": "How many pieces with twenty cuts? Comment your number!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.5, 0.4, 0.4, 0.6, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)

def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


S = {k: cues[k]["speech"][0] for k in TXT}
S1 = {k: cues[k]["speech"][1] for k in TXT}
E = dict(q0=S["c0"], f=S["c1"], s1=wp("c2", "Ten times"), s2=wp("c2", "Half of"), s3=wp("c2", "Plus one"), big=S["c3"], q=S["c4"], cta=wp("c4", "Comment"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)

def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
for k in ("f", "s1", "s2", "s3"):
    sfx(A.sfx_pop(600, 200), E[k], 0.25)
sfx(A.sfx_sparkle(), E["big"], 0.35)
sfx(A.sfx_pop(), E["q"], 0.25); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=72, seed=182)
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
