"""Episode 111 (Math Bites #45): "Which is bigger?" - three duels with a 3 s think timer (new format).
3^4 = 81 > 4^3 = 64; 2^100 = 1.27e30 > 100^10 = 1e20 (ratio 1.27e10 > ten billion); e^pi = 23.14 > pi^e = 22.46.
Run:  python3 build_audio.py
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert 3 ** 4 == 81 > 4 ** 3 == 64 and 2 ** 100 / 100 ** 10 > 1e10 and round(math.e ** math.pi, 2) == 23.14 > round(math.pi ** math.e, 2) == 22.46
THINK = 2.5
SEQ = [{"id": "open", "pause": 0.15}, {"id": "w0", "voice": "voice/w0.mp3", "gap": 0.2}, {"id": "w1", "voice": "voice/w1.mp3", "gap": 0.1}, {"id": "t1", "pause": THINK},
       {"id": "w2", "voice": "voice/w2.mp3", "gap": 0.35}, {"id": "w3", "voice": "voice/w3.mp3", "gap": 0.1}, {"id": "t2", "pause": THINK},
       {"id": "w4", "voice": "voice/w4.mp3", "gap": 0.35}, {"id": "w5", "voice": "voice/w5.mp3", "gap": 0.1}, {"id": "t3", "pause": THINK},
       {"id": "w6", "voice": "voice/w6.mp3", "gap": 0.35}, {"id": "w7", "voice": "voice/w7.mp3", "gap": 1.0}]
cues, total, clips = A.build_timeline(HERE, SEQ)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
E = dict(d1=st["w1"] + 0.05, t1=st["t1"], a1=st["w2"], d2=st["w3"] + 0.05, t2=st["t2"], a2=st["w4"] + 0.7, d3=st["w5"] + 0.05, t3=st["t3"], a3=st["w6"] + 0.2, a3b=P("w6", 1, 1),
         ask=st["w7"] + 0.1, cmt=st["w7"] + 1.0)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    on_voice = any(c["speech"][0] - 0.1 < t < c["speech"][1] + 0.1 for c in cues.values() if "speech" in c)
    mx.add_sfx(x, t, g * 0.3 * (0.35 if on_voice else 1.0))


sfx(A.sfx_ding(784, 0.8), 0.05, 0.5)
for k in ("d1", "d2", "d3"):
    sfx(A.sfx_pop(), E[k], 0.4)
for k in ("t1", "t2", "t3"):
    for i in range(3):
        sfx(A.sfx_tick(1500), E[k] + 0.1 + i, 0.45)
    sfx(A.sfx_thud(), E[k] + THINK - 0.05, 0.3)
for k in ("a1", "a2", "a3", "a3b"):
    sfx(A.sfx_sparkle(), E[k], 0.4)
sfx(A.sfx_pop(), E["ask"], 0.4); sfx(A.sfx_pop(900, 300), E["cmt"], 0.4)
music = A.music_math(total + 0.6, bpm=78, seed=111)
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
