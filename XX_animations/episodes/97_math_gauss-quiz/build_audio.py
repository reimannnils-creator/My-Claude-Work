"""Episode 97 (Math Bites #41): "Add 1 to 100 in 5 seconds" (Gauss quiz) - interactive short with a 5-second countdown.

Gauss's pairing trick: 1+100 = 2+99 = ... = 50+51 = 101, 50 pairs -> 50 x 101 = 5050. Ends with a reason-based like/subscribe ask.
Run:  python3 build_audio.py
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert sum(range(1, 101)) == 5050 == 50 * 101 and all(k + (101 - k) == 101 for k in range(1, 51))
SEQUENCE = [{"id": "open", "pause": 0.2}, {"id": "z0", "voice": "voice/z0.mp3", "gap": 0.1}, {"id": "count", "pause": 5.1}]
SEQUENCE += [{"id": f"z{i}", "voice": f"voice/z{i}.mp3", "gap": 0.35} for i in range(1, 6)] + [{"id": "z6", "voice": "voice/z6.mp3", "gap": 1.1}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
E = dict(count0=cues["count"]["start"] + 0.05, up=at("z1", 0.0),
         p1=at("z2", 0.3), p1sum=P("z2", 0, 1), p2=at("z3", 0.1), all=P("z3", 1, 1), mult=at("z4", 0.2), res=at("z4", 1.9),
         ask=at("z5", 0.1), like=at("z6", 0.1), sub=P("z6", 0, 1))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.5)
for i in range(5):
    sfx(A.sfx_tick(1500), E["count0"] + i, 0.9)
sfx(A.sfx_thud(), E["up"] - 0.05, 0.6)
sfx(A.sfx_pop(), E["p1"], 0.4); sfx(A.sfx_ding(1046.5, 0.6), E["p1sum"], 0.35); sfx(A.sfx_pop(900, 300), E["p2"], 0.4)
for i in range(8):
    sfx(A.sfx_tick(1300 + 80 * i), E["all"] + 0.08 * i, 0.25)
sfx(A.sfx_sparkle(), E["res"], 0.5)
sfx(A.sfx_pop(), E["like"], 0.45); sfx(A.sfx_pop(900, 300), E["sub"], 0.45)
music = A.music_math(total + 0.6, bpm=76, seed=97)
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
