"""Episode 165 (clean look): 1/2 + 1/4 + 1/8 + ... = 1 (bar that fills up); question: does the harmonic series 1/2 + 1/3 + 1/4 + ... stop? (no, it diverges).
Voice storm, lines z0..z6.
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert sum(0.5 ** k for k in range(1, 60)) > 0.999999
TXT = {
    "z0": "Walk to the wall: first half of the way, then half of the rest.",
    "z1": "One half. Then one quarter.",
    "z2": "Then one eighth, one sixteenth, and so on.",
    "z3": "You never stop adding, but the pieces get tiny.",
    "z4": "Together they fill the whole square. Forever, the sum is exactly one!",
    "z5": "So infinitely many numbers can add up to a finite number.",
    "z6": "Does one half plus one third plus one quarter, forever, also stop? Comment yes or no!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.4, 0.3, 0.3, 0.4, 0.5, 0.5, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)

def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


S = {k: cues[k]["speech"][0] for k in TXT}
S1 = {k: cues[k]["speech"][1] for k in TXT}
E = dict(w0=S["z0"], half=wp("z1", "One half"), quarter=wp("z1", "Then one quarter"), eighth=wp("z2", "one eighth"), sixteenth=wp("z2", "one sixteenth"), rest=wp("z2", "and so on"),
         tiny=S["z3"], full=wp("z4", "Forever"), fin=S["z5"], q=S["z6"], cta=wp("z6", "Comment"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)

def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
for k, g in (("half", 0.35), ("quarter", 0.3), ("eighth", 0.27), ("sixteenth", 0.24)):
    sfx(A.sfx_pop(500 + 120 * list(E).index(k), 150), E[k], g)
for i in range(10):
    sfx(A.sfx_tick(900 + 90 * i), E["rest"] + 0.15 + i * 0.12, 0.08)
sfx(A.sfx_whoosh(0.5, 400, 2400, rising=True), E["full"] - 0.1, 0.15)
sfx(A.sfx_sparkle(), E["full"] + 0.9, 0.4); sfx(A.sfx_ding(1568, 1.2), E["full"] + 0.93, 0.35)
sfx(A.sfx_pop(), E["q"], 0.25)
sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=72, seed=165)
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
