"""Episode 166 (clean look): Tower of Hanoi: 1 disk = 1 move, 2 = 3, 3 = 7, n = 2^n - 1; 64 disks = 18,446,744,073,709,551,615 moves; question: 10 disks (1023).
Voice storm, lines t0..t6.
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert 2 ** 1 - 1 == 1 and 2 ** 2 - 1 == 3 and 2 ** 3 - 1 == 7 and 2 ** 10 - 1 == 1023 and 2 ** 64 - 1 == 18446744073709551615
TXT = {
    "t0": "Tower of Hanoi: move all disks to the last peg. A big disk never goes on a small one.",
    "t1": "One disk: one move.",
    "t2": "Two disks: three moves. Three disks: seven moves.",
    "t3": "Every new disk doubles the moves, plus one.",
    "t4": "So n disks need two to the n, minus one moves.",
    "t5": "Sixty-four disks need eighteen quintillion moves. At one move per second, that is hundreds of billions of years.",
    "t6": "How many moves for ten disks? Comment your number!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.4, 0.3, 0.3, 0.4, 0.5, 0.6, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)

def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


S = {k: cues[k]["speech"][0] for k in TXT}
S1 = {k: cues[k]["speech"][1] for k in TXT}
E = dict(m1=S["t1"] + 0.2, m2=S["t2"] + 0.1, m3a=wp("t2", "Three disks") + 0.15, m3b=S1["t2"] - 0.15, end=S["t3"] - 0.1, d2=wp("t3", "doubles"), seq=S["t3"], fm=S["t4"],
         big=S["t5"], years=wp("t5", "hundreds"), q=S["t6"], cta=wp("t6", "Comment"))
E["m2b"] = wp("t2", "Three disks") - 0.1
E["m1b"] = E["m1"] + 0.7
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)

def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
for (a, b, n) in ((E["m1"], E["m1b"], 1), (E["m2"], E["m2b"], 3), (E["m3a"], E["m3b"], 7)):
    for i in range(n):
        sfx(A.sfx_thud(), a + (i + 0.85) * (b - a) / n, 0.2)
sfx(A.sfx_pop(), E["seq"], 0.25); sfx(A.sfx_pop(700, 200), E["d2"], 0.25)
sfx(A.sfx_whoosh(0.4, 500, 1800, rising=True), E["fm"] - 0.1, 0.15); sfx(A.sfx_ding(1568, 1.0), E["fm"] + 0.2, 0.3)
sfx(A.sfx_whoosh(0.6, 300, 2400, rising=True), E["big"], 0.15)
for i in range(14):
    sfx(A.sfx_tick(800 + 60 * i), E["big"] + 0.2 + i * 0.12, 0.06)
sfx(A.sfx_sparkle(), E["years"], 0.35)
sfx(A.sfx_pop(), E["q"], 0.25); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=72, seed=166)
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
