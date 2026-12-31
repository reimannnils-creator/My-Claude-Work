"""Episode 117 (Math Bites #47): 0 to the power of 0. Rule 1: x^0 = 1 (x != 0). Rule 2: 0^x = 0 (x > 0). They collide at 0^0.
Convention: 0^0 = 1 in combinatorics/analysis (binomial theorem, power series); in calculus the limit form is indeterminate, so some leave it undefined.
Run:  python3 build_audio.py
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert 5 ** 0 == 1 and 100 ** 0 == 1 and 0 ** 5 == 0 and 0 ** 100 == 0 and math.pow(0, 0) == 1
SEQ = [{"id": "open", "pause": 0.15}] + [{"id": f"z{i}", "voice": f"voice/z{i}.mp3", "gap": g} for i, g in enumerate([0.5, 0.4, 0.4, 0.5, 1.0])]
cues, total, clips = A.build_timeline(HERE, SEQ)
st = {k: v["start"] for k, v in cues.items()}
E = dict(r1a=st["z1"] + 0.3, r1b=st["z1"] + 1.0, r1c=st["z1"] + 2.0, r2a=st["z2"] + 0.3, r2b=st["z2"] + 1.0, r2c=st["z2"] + 2.0,
         v1=st["z3"] + 0.2, v2=st["z3"] + 2.4, v3=st["z3"] + 4.6, t1=st["z4"] + 0.2, t2=st["z4"] + 1.2, cmt=st["z4"] + 2.8, like=st["z4"] + 4.4)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    on_voice = any(c["speech"][0] - 0.1 < t < c["speech"][1] + 0.1 for c in cues.values() if "speech" in c)
    mx.add_sfx(x, t, g * 0.3 * (0.35 if on_voice else 1.0))


sfx(A.sfx_ding(784, 0.8), 0.05, 0.5)
for k in ("r1a", "r1b", "r2a", "r2b", "v2", "t1", "t2"):
    sfx(A.sfx_pop(600, 300), E[k], 0.4)
sfx(A.sfx_thud(), E["r1c"], 0.4); sfx(A.sfx_thud(), E["r2c"], 0.4); sfx(A.sfx_sparkle(), E["v1"], 0.4); sfx(A.sfx_pop(500, 200), E["v3"], 0.4)
sfx(A.sfx_pop(), E["cmt"], 0.4); sfx(A.sfx_pop(900, 300), E["like"], 0.4)
music = A.music_math(total + 0.6, bpm=76, seed=117)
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
