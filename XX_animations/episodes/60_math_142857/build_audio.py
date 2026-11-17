"""Episode 60 (Math Bites #31): "Math! 142857 - the cyclic number" - 1/7, multiples 2..6 are rotations, 7 x 142857 = 999999. Voice: river (ElevenLabs, speed 0.97).

Run:  python3 build_audio.py     (or ./make.sh 60_math_142857 from XX_animations/)
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

IDS = "k1,k2,k3,k4,k5".split(",")
SEQUENCE = [{"id": "open", "pause": 0.4}]
SEQUENCE += [{"id": i, "voice": f"voice/{i}.mp3", "gap": 0.5} for i in IDS[:-1]]
SEQUENCE += [{"id": IDS[-1], "voice": f"voice/{IDS[-1]}.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

assert [len(cues[c]["pauses"]) for c in ("k1", "k2", "k3", "k4", "k5")] == [0, 3, 1, 1, 3], "pause layout changed"
E = dict(
    seven=S0("k1") + 0.1, dec=S0("k1") + 1.6,                                # "One divided by seven is zero point one four two eight five seven, repeating."
    mul0=P("k2", 0, 1), mul1=S1("k2") - 0.15,                                # "Now multiply one four two eight five seven | by two, three, four, five, and six."
    same=S0("k3"), rot=P("k3", 0, 1),                                        # "The same six digits come back, | just rotated."
    x7=S0("k4"), nines=P("k4", 0, 1),                                        # "But multiply by seven, | and you get nine nine nine nine nine nine."
    why=S0("k5"), f1=P("k5", 0, 1), f2=P("k5", 1, 1) , follow=P("k5", 2, 1),  # "That is why one over seven repeats: | seven times ... | is one million minus one. | Follow for more."
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)

SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
for k in ("seven", "dec", "same", "x7", "why", "f1", "f2"):
    sfx(A.sfx_pop(650, 260), E[k], 0.25)
for i in range(5):
    sfx(A.sfx_tick(900 + 90 * i), E["mul0"] + (E["mul1"] - E["mul0"]) * i / 4, 0.2)
sfx(A.sfx_ding(523.3, 1.0), E["nines"], 0.15)
music = A.music_math(total + 0.6, bpm=58, seed=60)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
DUCK_SFX = 0.9
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, DUCK_SFX)
raw = mx.render(duck=0.5, duck_sfx=DUCK_SFX)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
