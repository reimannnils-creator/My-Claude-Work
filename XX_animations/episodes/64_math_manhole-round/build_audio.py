"""Episode 64 (funny Math short, photos): "Why are manhole covers round?" - a square lid of side s has diagonal s*sqrt(2) > s, so it can be tilted through its own opening; a circle has constant width. Voices: river + honey. Photos generated with Claude Hub, cut out with assets_custom/cutout.py.

Run:  python3 build_audio.py     (or ./make.sh 64_math_manhole-round from XX_animations/)
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

IDS = "d1,d2,d3,d4,d5,d6,d7".split(",")
SEQUENCE = [{"id": "open", "pause": 0.05}]
SEQUENCE += [{"id": i, "voice": f"voice/{i}.mp3", "gap": 0.3} for i in IDS[:-1]]
SEQUENCE += [{"id": IDS[-1], "voice": f"voice/{IDS[-1]}.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

assert [len(cues[c]["pauses"]) for c in ("d3", "d4", "d6", "d7")] == [1, 1, 1, 2], "pause layout changed"
import math as _m
assert abs(_m.sqrt(2) - 1.41421) < 1e-4 and _m.sqrt(2) > 1
E = dict(
    sq=S0("d3"), diag=P("d3", 0, 1),                                       # d3 "A square cover has a problem. | Its diagonal is longer than its sides."
    tilt=S0("d4"), fall=P("d4", 0, 1) + 0.1, scream=S0("d5"),               # d4 "Tilt it, | and it slips straight through the hole."   d5 honey "Whoaaa! Help!"
    round=S0("d6"), same=P("d6", 0, 1),                                    # d6 "A circle is equally wide in every direction. | It can never fall in."
    prompt=S0("d7"), sub=P("d7", 0, 1),                                    # d7 "What else should be round? | Comment your idea, | and subscribe!"
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)

SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


for k in ("sq", "diag", "round", "same", "prompt"):
    sfx(A.sfx_pop(650, 260), E[k], 0.22)
sfx(A.sfx_whoosh(0.5, 400, 3000, True), E["tilt"] + 0.3, 0.2)
sfx(A.sfx_fall(0.5), E["fall"], 0.3); sfx(A.sfx_thud(0.4, 110, 40), E["fall"] + 0.5, 0.35)
sfx(A.sfx_ding(1318.5, 1.0), E["same"] + 0.6, 0.25)
sfx(A.sfx_ding(784, 0.8), E["sub"] + 1.1, 0.25)
music = A.music_math(total + 0.6, bpm=70, seed=64)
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
