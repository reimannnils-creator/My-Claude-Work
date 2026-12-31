"""Episode 172 (clean look): lazy caterer: 0..4 cuts give 1,2,4,7,11 pieces, formula n(n+1)/2+1; question: 10 cuts (56).
Voice storm, lines c0..c6.
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert 4 * 5 // 2 + 1 == 11 and 10 * 11 // 2 + 1 == 56
TXT = {
    "c0": "How many pieces can you cut a pizza into with four straight cuts?",
    "c1": "No cut: one piece. One cut: two pieces.",
    "c2": "Two cuts: four pieces. Three cuts: seven pieces.",
    "c3": "Each new cut crosses all the old ones, so it adds as many pieces as its number.",
    "c4": "Four cuts: eleven pieces!",
    "c5": "The formula is n times n plus one, divided by two, plus one.",
    "c6": "How many pieces with ten cuts? Comment your number!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.5, 0.3, 0.3, 0.4, 0.5, 0.6, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)

def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


S = {k: cues[k]["speech"][0] for k in TXT}
S1 = {k: cues[k]["speech"][1] for k in TXT}
E = dict(q0=S["c0"], k0=S["c1"], k1=wp("c1", "One cut"), k2=S["c2"], k3=wp("c2", "Three cuts"), why=S["c3"], k4=S["c4"], fm=S["c5"], q=S["c6"], cta=wp("c6", "Comment"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)

def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
for k in ("k1", "k2", "k3", "k4"):
    sfx(A.sfx_whoosh(0.25, 800, 2600, rising=True), E[k] - 0.05, 0.18); sfx(A.sfx_pop(500, 200), E[k] + 0.15, 0.25)
sfx(A.sfx_sparkle(), E["k4"] + 0.4, 0.35)
sfx(A.sfx_whoosh(0.4, 500, 1800, rising=True), E["fm"] - 0.1, 0.15); sfx(A.sfx_ding(1568, 1.0), E["fm"] + 0.2, 0.3)
sfx(A.sfx_pop(), E["q"], 0.25); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=72, seed=172)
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
