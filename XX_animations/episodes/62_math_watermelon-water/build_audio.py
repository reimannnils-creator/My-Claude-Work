"""Episode 62 (funny Math short, photos): "A hundred kilos of watermelons, 99 % water, dried to 98 % water - how heavy now?" 100 kg * 1 % = 1 kg of dry matter = 2 % of the new total -> 50 kg. Voices: river + honey. Photo generated with Claude Hub, cut out with assets_custom/cutout.py.

Run:  python3 build_audio.py     (or ./make.sh 62_math_watermelon-water from XX_animations/)
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

IDS = "b1,b2,b3,b4,b5,b6,b7,b8".split(",")
SEQUENCE = [{"id": "open", "pause": 0.05}]
SEQUENCE += [{"id": i, "voice": f"voice/{i}.mp3", "gap": 0.3} for i in IDS[:-1]]
SEQUENCE += [{"id": IDS[-1], "voice": f"voice/{IDS[-1]}.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

assert [len(cues[c]["pauses"]) for c in ("b1", "b2", "b3", "b5", "b6", "b8")] == [1, 1, 1, 1, 3, 1], "pause layout changed"
assert 100 * 0.01 == 1.0 and 1 / 0.02 == 50.0
E = dict(
    water=P("b1", 0, 1),                                                    # b1 "A farmer has a hundred kilos of watermelons. | Ninety-nine percent of that is water."
    sun=S0("b2"), pct98=P("b2", 0, 1),                                      # b2 "He lets them dry in the sun, | until they are ninety-eight percent water."
    shrug=S0("b3"), ask=S0("b4"),                                           # b3 honey "Pfff, that is only one percent."   b4 "So how heavy are they now?"
    drop=S0("b5"), half=P("b5", 0, 1),                                      # b5 "Only fifty kilos! | Half of the weight is gone!"
    dry=S0("b6"), two=S0("b6") + 2.0, all50=P("b6", 1, 1),                  # b6 "The dry part is one kilo, | and one kilo is two percent. | So everything weighs fifty."
    brain=S0("b7"), prompt=S0("b8"), sub=P("b8", 0, 1),                     # b7 honey "My brain just left the chat."   b8 "What was your guess? | Comment it, ..."
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)

SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


for k in ("water", "pct98", "shrug", "ask", "half", "dry", "two", "brain", "prompt"):
    sfx(A.sfx_pop(650, 260), E[k], 0.22)
sfx(A.sfx_whoosh(0.8, 300, 2500, True), E["sun"], 0.2)
for i in range(8):
    sfx(A.sfx_tick(1500 - 90 * i), E["drop"] + i * 0.14, 0.18)
sfx(A.sfx_thud(0.3, 140, 50), E["drop"] + 1.2, 0.3)
sfx(A.sfx_ding(1318.5, 1.0), E["all50"] + 0.8, 0.25)
sfx(A.sfx_ding(784, 0.8), E["sub"] + 1.1, 0.25)
music = A.music_math(total + 0.6, bpm=70, seed=62)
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
