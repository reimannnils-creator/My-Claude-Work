"""Episode 61 (funny Math short, photos): "One 18-inch pizza or two 12-inch pizzas?" - areas pi*9^2 = 254.5 vs 2*pi*6^2 = 226.2 square inches (+12.5 %). Voices: river (narrator, 0.97) + honey (stickman). Photo: generated with Claude Hub (gpt_image_2), cut out with assets_custom/cutout.py.

Run:  python3 build_audio.py     (or ./make.sh 61_math_pizza-size from XX_animations/)
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

IDS = "a1,a2,a3,a4,a5,a6,a7".split(",")
SEQUENCE = [{"id": "open", "pause": 0.05}]
SEQUENCE += [{"id": i, "voice": f"voice/{i}.mp3", "gap": 0.3} for i in IDS[:-1]]
SEQUENCE += [{"id": IDS[-1], "voice": f"voice/{IDS[-1]}.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

assert [len(cues[c]["pauses"]) for c in ("a3", "a4", "a7")] == [3, 1, 1], "pause layout changed"
import math as _m
AREA_BIG, AREA_SMALL = _m.pi * 9 ** 2, 2 * _m.pi * 6 ** 2
assert round(AREA_BIG) == 254 and round(AREA_SMALL) == 226 and round((AREA_BIG / AREA_SMALL - 1) * 100, 1) == 12.5
E = dict(
    pickb=S0("a2") + 0.45,                                                  # a2 honey "Two! More pizzas, more pizza!"
    plot=S0("a3"), formula=P("a3", 0, 1), area_a=P("a3", 1, 1),             # a3 "Plot twist: | pizza is measured by area. | The big one is about 254 square inches."
    area_b=P("a4", 0, 1),                                                   # a4 "The two small ones? | Only about 226."
    lied=S0("a5"), more=S0("a6") + 0.5,                                     # a5 honey "I have been lied to my whole life!"  a6 "... twelve and a half percent more."
    ask=S0("a7"), sub=P("a7", 0, 1),                                        # a7 "Which one do you pick? | Comment A or B, and subscribe ..."
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)

SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_whoosh(0.4, 400, 3000, True), 0.05, 0.2)
for k in ("pickb", "formula", "lied", "ask"):
    sfx(A.sfx_pop(650, 260), E[k], 0.25)
sfx(A.sfx_fail_horn(), E["plot"] + 0.0, 0.12)
for k in ("area_a", "area_b"):
    for i in range(6):
        sfx(A.sfx_tick(900 + 140 * i), E[k] + i * 0.1, 0.18)
    sfx(A.sfx_ding(1318.5, 1.0), E[k] + 0.85, 0.25)
sfx(A.sfx_ding(1046.5, 1.0), E["more"], 0.3)
sfx(A.sfx_ding(784, 0.8), E["sub"] + 1.0, 0.25)
music = A.music_math(total + 0.6, bpm=70, seed=61)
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
