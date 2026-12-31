"""Episode 122 (Math Bites #49): the 37 trick. A three-digit number with equal digits aaa = 111*a; its digit sum is 3a; so aaa / (3a) = 111/3 = 37.
Examples 222 / 6 = 37 and 555 / 15 = 37.
Run:  python3 build_audio.py
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert all(111 * a / (3 * a) == 37 for a in range(1, 10)) and 222 / 6 == 37 and 555 / 15 == 37 and 111 == 3 * 37
SEQ = [{"id": "open", "pause": 0.15}] + [{"id": f"t{i}", "voice": f"voice/t{i}.mp3", "gap": g} for i, g in enumerate([0.4, 0.35, 0.4, 0.4, 0.5, 1.0])]
cues, total, clips = A.build_timeline(HERE, SEQ)
st = {k: v["start"] for k, v in cues.items()}
E = dict(n1=st["t0"] + 1.1, n2=st["t0"] + 2.6, s1=st["t1"] + 0.3, s2=st["t1"] + 1.9, d1=st["t2"] + 0.2, r1=st["t2"] + 3.4, a1=st["t3"] + 0.3, a2=st["t3"] + 1.1, a3=st["t3"] + 2.4, a4=st["t3"] + 4.0,
         w1=st["t4"] + 0.3, w2=st["t4"] + 1.4, w3=st["t4"] + 3.3, w4=st["t4"] + 5.4, w5=st["t4"] + 6.0, cmt=st["t5"] + 1.5, sub=st["t5"] + 3.2)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    on_voice = any(c["speech"][0] - 0.1 < t < c["speech"][1] + 0.1 for c in cues.values() if "speech" in c)
    mx.add_sfx(x, t, g * 0.3 * (0.35 if on_voice else 1.0))


sfx(A.sfx_ding(784, 0.8), 0.05, 0.5)
for k in ("n1", "n2", "s1", "s2", "d1", "a1", "a2", "a3", "w1", "w2", "w4"):
    sfx(A.sfx_pop(600, 300), E[k], 0.4)
for k in ("r1", "a4", "w3"):
    sfx(A.sfx_sparkle(), E[k], 0.45)
sfx(A.sfx_pop(), E["cmt"], 0.4); sfx(A.sfx_pop(900, 300), E["sub"], 0.4)
music = A.music_math(total + 0.6, bpm=76, seed=122)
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
