"""Episode 153 (clean look, series YOU DECIDE): answer to episode 147 - squares on a chessboard: 8^2 + 7^2 + ... + 1^2 = 204 (a k x k square has (9-k)^2 positions).
Opens with a 'YESTERDAY' banner. Publish the day AFTER 147. Voice storm.
Run:  ./make.sh 153_math_chessboard-answer   (from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert [(9 - k) ** 2 for k in range(1, 4)] == [64, 49, 36] and sum((9 - k) ** 2 for k in range(1, 9)) == 204

TXT = {
    "d1": "Yesterday's question: how many squares are on a chessboard?",
    "d2": "Sixty-four small ones. Forty-nine of size two. Thirty-six of size three.",
    "d3": "And so on, down to one big square.",
    "d4": "Add them all up: two hundred four! Did you guess right? Comment below!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.0, 0.3, 0.3, 0.3])] + [{"id": "end", "pause": 1.8}]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


s3 = cues["d3"]["start"]
ks = [wp("d2", "Sixty-four") - 0.05, wp("d2", "Forty-nine") - 0.05, wp("d2", "Thirty-six") - 0.05] + [s3 + 0.15 + 0.45 * i for i in range(5)]
E = dict(back1=cues["d1"]["end"] - 0.1, ks=ks, fin=wp("d4", "two hundred four") - 0.05)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_whoosh(0.9, 300, 2200, rising=True), 0.25, 0.16); sfx(A.sfx_ding(784, 1.0), 0.3, 0.3)
for i, tk in enumerate(ks):
    sfx(A.sfx_pop(450 + 70 * i, 800 + 90 * i), tk, 0.25); sfx(A.sfx_ding(880 * (1.0595 ** (2 * i)), 0.6), tk + 0.03, 0.15)
sfx(A.sfx_sparkle(), E["fin"], 0.35); sfx(A.sfx_ding(1568, 1.3), E["fin"] + 0.03, 0.3); sfx(A.sfx_whoosh(0.6, 500, 2800, rising=True), E["fin"] - 0.4, 0.15)
music = A.music_math(total + 0.6, bpm=72, seed=153)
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
