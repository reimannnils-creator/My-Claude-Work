"""Episode 118 (Math Bites #48): is zero even? Even = n = 2k for an integer k (0 = 2*0), i.e. splits into pairs with nothing left over.
Parity alternates along the integers: ..., -1 odd, 0 even, 1 odd, ...
Run:  python3 build_audio.py
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert 0 % 2 == 0 and (-1) % 2 == 1 and 1 % 2 == 1
SEQ = [{"id": "open", "pause": 0.15}] + [{"id": f"y{i}", "voice": f"voice/y{i}.mp3", "gap": g} for i, g in enumerate([0.5, 0.4, 0.4, 0.5, 1.0])]
cues, total, clips = A.build_timeline(HERE, SEQ)
st = {k: v["start"] for k, v in cues.items()}
E = dict(c1=st["y0"] + 0.6, c2=st["y0"] + 1.1, c3=st["y0"] + 1.6, q=st["y0"] + 2.1, d6=st["y1"] + 1.6, d5=st["y1"] + 3.3, z1=st["y2"] + 0.3, z2=st["y2"] + 1.8, z3=st["y2"] + 2.9, even=st["y2"] + 4.0,
         hot=st["y3"] + 3.2, cmt=st["y4"] + 1.6, sub=st["y4"] + 3.4)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    on_voice = any(c["speech"][0] - 0.1 < t < c["speech"][1] + 0.1 for c in cues.values() if "speech" in c)
    mx.add_sfx(x, t, g * 0.3 * (0.35 if on_voice else 1.0))


sfx(A.sfx_ding(784, 0.8), 0.05, 0.5)
for k in ("c1", "c2", "c3", "q", "z1", "z2", "z3"):
    sfx(A.sfx_pop(600, 300), E[k], 0.4)
sfx(A.sfx_ding(660, 0.6), E["d6"], 0.4); sfx(A.sfx_thud(), E["d5"], 0.35); sfx(A.sfx_sparkle(), E["even"], 0.45); sfx(A.sfx_pop(900, 300), E["hot"], 0.4)
sfx(A.sfx_pop(), E["cmt"], 0.4); sfx(A.sfx_pop(900, 300), E["sub"], 0.4)
music = A.music_math(total + 0.6, bpm=76, seed=118)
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
