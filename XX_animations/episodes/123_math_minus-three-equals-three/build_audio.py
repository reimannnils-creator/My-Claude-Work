"""Episode 123 (Math Bites #50): fake proof -3 = 3. (-3)^2 = 3^2 = 9; taking the root of both sides wrongly gives -3 = 3.
The false step: sqrt(x^2) = |x| (principal root is non-negative), so sqrt((-3)^2) = 3.
Run:  python3 build_audio.py
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert (-3) ** 2 == 3 ** 2 == 9 and math.sqrt((-3) ** 2) == abs(-3) == 3
SEQ = [{"id": "open", "pause": 0.15}] + [{"id": f"m{i}", "voice": f"voice/m{i}.mp3", "gap": g} for i, g in enumerate([0.4, 0.35, 0.4, 0.5, 1.0])]
cues, total, clips = A.build_timeline(HERE, SEQ)
st = {k: v["start"] for k, v in cues.items()}
E = dict(a=st["m1"] + 0.3, b=st["m1"] + 1.6, c=st["m2"] + 0.2, d=st["m2"] + 2.2, e=st["m2"] + 4.4, w1=st["m3"] + 0.8, w2=st["m3"] + 2.6, w3=st["m3"] + 3.4, w4=st["m3"] + 4.8, w5=st["m3"] + 6.7,
         cmt=st["m4"] + 1.4, sub=st["m4"] + 3.0)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    on_voice = any(c["speech"][0] - 0.1 < t < c["speech"][1] + 0.1 for c in cues.values() if "speech" in c)
    mx.add_sfx(x, t, g * 0.3 * (0.35 if on_voice else 1.0))


sfx(A.sfx_ding(784, 0.8), 0.05, 0.5)
for k in ("a", "b", "c", "d", "w2", "w4"):
    sfx(A.sfx_pop(600, 300), E[k], 0.4)
sfx(A.sfx_thud(), E["e"], 0.5); sfx(A.sfx_thud(), E["w1"], 0.4); sfx(A.sfx_pop(500, 200), E["w3"], 0.3); sfx(A.sfx_sparkle(), E["w5"], 0.45)
sfx(A.sfx_pop(), E["cmt"], 0.4); sfx(A.sfx_pop(900, 300), E["sub"], 0.4)
music = A.music_math(total + 0.6, bpm=76, seed=123)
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
