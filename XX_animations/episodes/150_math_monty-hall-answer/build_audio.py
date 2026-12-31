"""Episode 150 (clean look, series YOU DECIDE): answer to episode 144 - Monty Hall solved. Three equally likely cases (car behind door 1 / 2 / 3), you always pick door 1:
staying wins in 1 case, switching in 2 cases -> staying 1/3, switching 2/3. Opens with a 'YESTERDAY' banner. Publish the day AFTER 144. Voice storm.
Run:  ./make.sh 150_math_monty-hall-answer   (from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

cases = [(c, [d for d in (1, 2) if d != c][0] if c == 0 else 3 - c) for c in range(3)]     # (car door index, host opens)
assert sum(1 for c in range(3) if c == 0) == 1 and sum(1 for c in range(3) if c != 0) == 2    # stay wins once, switch wins twice

TXT = {
    "a1": "Yesterday's question: stay, or switch? The answer: always switch!",
    "a2": "Say the car is behind door one. Staying wins.",
    "a3": "Say it is behind door two. The host opens door three. Switching wins.",
    "a4": "Behind door three? He opens door two. Switching wins again.",
    "a5": "Staying wins one time in three. Switching wins two times in three! Did you pick right? Comment below!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.0, 0.3, 0.25, 0.25, 0.3])] + [{"id": "end", "pause": 1.8}]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


E = dict(back1=cues["a1"]["end"] - 0.15, rA=cues["a2"]["start"] + 0.05, hA=cues["a2"]["start"] + 0.7, vA=wp("a2", "Staying wins") - 0.05,
         rB=cues["a3"]["start"] + 0.05, hB=wp("a3", "The host opens"), vB=wp("a3", "Switching wins") - 0.05,
         rC=cues["a4"]["start"] + 0.05, hC=wp("a4", "He opens"), vC=wp("a4", "Switching wins again") - 0.05,
         tA=wp("a5", "Staying wins") - 0.05, tB=wp("a5", "Switching wins") - 0.05, cta=wp("a5", "Did you"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.3, 0.35)
for rk, hk, vk, win in (("rA", "hA", "vA", False), ("rB", "hB", "vB", True), ("rC", "hC", "vC", True)):
    for i in range(3):
        sfx(A.sfx_pop(500 + 100 * i, 800 + 100 * i), E[rk] + i * 0.1, 0.2)
    sfx(A.sfx_thud(0.3, 160, 70), E[hk], 0.18)
    sfx(A.sfx_sparkle(), E[vk], 0.25); sfx(A.sfx_ding(1046.5 if not win else 1318.5, 0.9), E[vk] + 0.03, 0.2)
sfx(A.sfx_whoosh(0.5, 400, 1800, rising=True), E["tA"] - 0.1, 0.15)
for j in range(6):
    sfx(A.sfx_tick(1100 + 70 * j), E["tA"] + 0.05 + j * 0.1, 0.07)
for j in range(8):
    sfx(A.sfx_tick(1200 + 70 * j), E["tB"] + 0.05 + j * 0.09, 0.07)
sfx(A.sfx_sparkle(), E["tB"] + 0.6, 0.35); sfx(A.sfx_ding(1568, 1.2), E["tB"] + 0.65, 0.3); sfx(A.sfx_pop(900, 300), E["cta"], 0.35)
music = A.music_math(total + 0.6, bpm=72, seed=150)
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
