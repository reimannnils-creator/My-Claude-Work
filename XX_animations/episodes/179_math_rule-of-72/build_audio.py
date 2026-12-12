"""Episode 179 (clean look): rule of 72: years to double = 72 / rate; 6% = 12 years, 9% = 8, 12% = 6; question: 8% (9 years).
Voice storm, lines r0..r4.
"""

import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert 72 // 6 == 12 and 72 // 9 == 8 and 72 // 12 == 6 and 72 // 8 == 9
TXT = {
    "r0": "How long does money take to double?",
    "r1": "Divide seventy-two by the interest rate.",
    "r2": "At six percent: seventy-two divided by six is twelve years.",
    "r3": "At nine percent: eight years. At twelve percent: six years.",
    "r4": "How many years to double at eight percent? Comment your number!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.5, 0.4, 0.5, 0.6, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)

def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


S = {k: cues[k]["speech"][0] for k in TXT}
S1 = {k: cues[k]["speech"][1] for k in TXT}
E = dict(q0=S["r0"], f=S["r1"], a=S["r2"], six=wp("r2", "seventy-two divided"), ans=wp("r2", "twelve"), b=S["r3"], nine=wp("r3", "At nine"), tw=wp("r3", "At twelve"), q=S["r4"], cta=wp("r4", "Comment"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)

def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
for k in ("f", "six", "nine", "tw"):
    sfx(A.sfx_pop(600, 200), E[k], 0.25)
sfx(A.sfx_sparkle(), E["ans"], 0.35)
sfx(A.sfx_pop(), E["q"], 0.25); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=72, seed=179)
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
