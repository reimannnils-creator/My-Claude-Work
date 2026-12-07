"""Episode 147 (clean look, series YOU DECIDE): how many squares are on a chessboard - part 1 (cliffhanger). 64 small ones, but 2x2, 4x4 ... 8x8 squares count too.
Answer: 8^2 + 7^2 + ... + 1^2 = 204 (episode 153, opens with a 'YESTERDAY' banner). Voice storm.
Run:  ./make.sh 147_math_chessboard-squares   (from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert sum(k * k for k in range(1, 9)) == 204 and 8 * 8 == 64

TXT = {
    "c1": "How many squares are on a chessboard? Sixty-four, right?",
    "c2": "Wait. Look at this one. And this one. Those are squares too!",
    "c3": "So how many are there in total? Comment your number. The answer comes in the next video!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.0, 0.4, 0.3])] + [{"id": "end", "pause": 1.8}]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


E = dict(sixty=wp("c1", "Sixty-four") - 0.05, sq1=wp("c2", "Look at this") + 0.1, sq2=wp("c2", "And this") + 0.1, sq3=wp("c2", "Those are") + 0.05, plus=wp("c2", "Those are") + 0.05,
         ask=wp("c3", "Comment your") - 0.15, hA=wp("c3", "number") - 0.05, foot=wp("c3", "The answer") - 0.1)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_whoosh(0.9, 300, 2200, rising=True), 0.25, 0.18)
for j in range(10):
    sfx(A.sfx_tick(1000 + 70 * j), E["sixty"] + 0.04 + j * 0.075, 0.1)
sfx(A.sfx_ding(1046.5, 0.9), E["sixty"] + 0.85, 0.28)
for k, key in enumerate(("sq1", "sq2", "sq3")):
    sfx(A.sfx_pop(500 + 120 * k, 900 + 150 * k), E[key], 0.35); sfx(A.sfx_sparkle(), E[key] + 0.02, 0.3); sfx(A.sfx_ding(880 * (1.25 ** k), 0.8), E[key] + 0.04, 0.22)
sfx(A.sfx_ding(784, 1.0), E["ask"], 0.3); sfx(A.sfx_pop(900, 300), E["hA"], 0.3); sfx(A.sfx_sparkle(), E["foot"], 0.3)
music = A.music_math(total + 0.6, bpm=72, seed=147)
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
