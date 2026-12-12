"""Episode 180 (clean look): Fibonacci: 1,1,2,3,5,8,13,21,34 -> 55; question: what comes after 34 (55).
Voice storm, lines b0..b4.
"""

import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert 21 + 34 == 55
TXT = {
    "b0": "Fibonacci: add the last two numbers.",
    "b1": "One plus one is two. One plus two is three.",
    "b2": "Two plus three is five. Three plus five is eight.",
    "b3": "Then thirteen, twenty-one, thirty-four.",
    "b4": "What comes after thirty-four? Comment your number!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.5, 0.4, 0.4, 0.6, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)

def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


S = {k: cues[k]["speech"][0] for k in TXT}
S1 = {k: cues[k]["speech"][1] for k in TXT}
E = dict(q0=S["b0"], s1=wp("b1", "One plus one"), s2=wp("b1", "One plus two"), s3=wp("b2", "Two plus three"), s4=wp("b2", "Three plus five"), n13=wp("b3", "thirteen"), n21=wp("b3", "twenty-one"), n34=wp("b3", "thirty-four"), q=S["b4"], cta=wp("b4", "Comment"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)

def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
for k in ("s1", "s2", "s3", "s4", "n13", "n21", "n34"):
    sfx(A.sfx_pop(600, 200), E[k], 0.25)
sfx(A.sfx_pop(), E["q"], 0.25); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=72, seed=180)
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
