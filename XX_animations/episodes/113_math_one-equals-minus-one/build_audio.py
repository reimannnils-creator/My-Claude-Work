"""Episode 113 (Math Bites #46): "1 = -1" fake proof. 1 = sqrt(1) = sqrt((-1)(-1)) = sqrt(-1)*sqrt(-1) = i*i = -1.
The false step: sqrt(ab) = sqrt(a)*sqrt(b) needs at least one of a, b >= 0 (principal roots). For a = b = -1: sqrt(1) = 1 but i*i = -1.
Run:  python3 build_audio.py
"""
import cmath
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert math.sqrt(1) == 1 and cmath.sqrt(-1) * cmath.sqrt(-1) == -1 and cmath.sqrt((-1) * (-1)) != cmath.sqrt(-1) * cmath.sqrt(-1)
SEQ = [{"id": "open", "pause": 0.15}] + [{"id": f"m{i}", "voice": f"voice/m{i}.mp3", "gap": g} for i, g in enumerate([0.4, 0.3, 0.3, 0.5, 0.4, 1.0])]
cues, total, clips = A.build_timeline(HERE, SEQ)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
E = dict(l1=at("m1", 0.1), l2=at("m2", 0.1), l3=P("m2", 1, 1) + 0.1, l4=at("m3", 0.1), l5=P("m3", 0, 1) + 0.15, wrong=at("m4", 0.1), why=P("m4", 0, 1) + 0.3, ask=at("m5", 0.1), cmt=P("m5", 0, 1) + 0.1, sub=P("m5", 1, 1))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    on_voice = any(c["speech"][0] - 0.1 < t < c["speech"][1] + 0.1 for c in cues.values() if "speech" in c)
    mx.add_sfx(x, t, g * 0.3 * (0.35 if on_voice else 1.0))


sfx(A.sfx_ding(784, 0.8), 0.05, 0.5)
for k in ("l1", "l2", "l3", "l4", "l5"):
    sfx(A.sfx_pop(600, 300), E[k], 0.4)
sfx(A.sfx_thud(), E["wrong"], 0.5); sfx(A.sfx_sparkle(), E["why"], 0.4); sfx(A.sfx_pop(), E["cmt"], 0.4); sfx(A.sfx_pop(900, 300), E["sub"], 0.4)
music = A.music_math(total + 0.6, bpm=76, seed=113)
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
