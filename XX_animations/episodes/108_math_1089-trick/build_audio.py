"""Episode 108 (Math Bites #43): the 1089 trick (~24 s). Pick abc with |a-c| >= 2, reverse, subtract, reverse, add -> 1089.
Proof used on screen: difference = 99(a-c) has digits (d-1), 9, (10-d) with d = a-c; its reverse is (10-d), 9, (d-1); the sum is always 1089.
Example 532: 532 - 235 = 297; 297 + 792 = 1089. Ends with like ask (mid, after the reveal) + comment + subscribe.
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

rev = lambda n: int(str(n).zfill(3)[::-1])  # noqa: E731
for a in range(1, 10):
    for c in range(0, 10):
        if abs(a - c) >= 2:
            n = 100 * a + c + 10 * 5
            d = abs(n - rev(n))
            assert d + rev(d) == 1089, n
assert 532 - 235 == 297 and 297 + 792 == 1089

SEQ = [{"id": "open", "pause": 0.15}, {"id": "t0", "voice": "voice/t0.mp3", "gap": 1.0}, {"id": "t1", "voice": "voice/t1.mp3", "gap": 1.0},
       {"id": "t2", "voice": "voice/t2.mp3", "gap": 0.9}, {"id": "t3", "voice": "voice/t3.mp3", "gap": 0.5}, {"id": "t4", "voice": "voice/t4.mp3", "gap": 0.4},
       {"id": "t5", "voice": "voice/t5.mp3", "gap": 0.9}]
cues, total, clips = A.build_timeline(HERE, SEQ)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
E = dict(num=P("t0", 0, 1), s1=at("t1", 0.2), s2=at("t2", 0.2), res=at("t3", 0.05), like=P("t3", 1, 1) - 0.5,
         why=at("t4", 0.1), mid=at("t4", 0.1) + 1.0, nine=P("t4", 0, 1) + 0.2, cmt=at("t5", 0.1), sub=P("t5", 0, 1))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 0.8), 0.05, 0.5); sfx(A.sfx_pop(), E["num"], 0.4)
for k in ("s1", "s2"):
    sfx(A.sfx_pop(700, 300), E[k], 0.4); sfx(A.sfx_tick(1600), E[k] + 1.0, 0.3)
sfx(A.sfx_sparkle(), E["res"], 0.6); sfx(A.sfx_pop(500, 900), E["like"], 0.4)
sfx(A.sfx_tick(1400), E["mid"], 0.3); sfx(A.sfx_ding(1046.5, 0.8), E["nine"], 0.35)
sfx(A.sfx_pop(), E["cmt"], 0.4); sfx(A.sfx_pop(900, 300), E["sub"], 0.4)
music = A.music_math(total + 0.6, bpm=82, seed=108)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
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
