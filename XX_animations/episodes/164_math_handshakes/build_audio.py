"""Episode 164 (clean look): handshake problem: n people, every pair shakes once = n(n-1)/2. 3 -> 3, 4 -> 6, 5 -> 10, 23 -> 253 (30 -> 435).
Voice storm, lines h0..h6.
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert 3 * 2 // 2 == 3 and 4 * 3 // 2 == 6 and 5 * 4 // 2 == 10 and 23 * 22 == 506 and 23 * 22 // 2 == 253 and 30 * 29 // 2 == 435
TXT = {
    "h0": "Twenty-three people shake hands with everyone. How many handshakes?",
    "h1": "Three people: three handshakes.",
    "h2": "Four people: six. Five people: ten.",
    "h3": "Everyone shakes with all the others, but every handshake is counted twice.",
    "h4": "So it is n times n minus one, divided by two.",
    "h5": "Twenty-three times twenty-two, divided by two. Two hundred fifty-three!",
    "h6": "How many handshakes for thirty people? Comment your answer!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.5, 0.3, 0.3, 0.4, 0.4, 0.5, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


S = {k: cues[k]["speech"][0] for k in TXT}
E = dict(n3=S["h1"] - 0.1, n4=wp("h2", "Four") - 0.1, n5=wp("h2", "Five") - 0.1, fm=wp("h4", "n times") - 0.1, n23=S["h5"] - 0.3,
         e506=wp("h5", "divided"), e253=wp("h5", "Two hundred"), cta=wp("h6", "Comment"))
E["end5"] = E["n23"]
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)

def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
for k, n in (("n3", 3), ("n4", 6), ("n5", 10)):
    sfx(A.sfx_whoosh(0.35, 500, 1800, rising=True), E[k] - 0.05, 0.12)
    for i in range(n):
        sfx(A.sfx_tick(1300 + 60 * i), E[k] + 0.4 + i * (1.4 / n), 0.08)
sfx(A.sfx_pop(), E["fm"], 0.3)
sfx(A.sfx_whoosh(0.5, 400, 2400, rising=True), E["n23"], 0.15)
for i in range(18):
    sfx(A.sfx_tick(1000 + 70 * i), E["n23"] + 0.3 + i * 0.1, 0.06)
sfx(A.sfx_pop(), E["e506"], 0.3)
sfx(A.sfx_sparkle(), E["e253"], 0.4); sfx(A.sfx_ding(1568, 1.2), E["e253"] + 0.03, 0.35)
sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=72, seed=164)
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
