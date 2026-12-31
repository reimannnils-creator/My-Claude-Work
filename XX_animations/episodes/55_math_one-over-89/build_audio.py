"""Episode 55 (Math Bites #28): "Math! 1/89 hides the Fibonacci numbers" - timeline + events + sound mix. Voice: river (ElevenLabs, speed 0.97).

Run:  python3 build_audio.py     (or ./make.sh 55_math_one-over-89 from XX_animations/)
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

IDS = "f1,f2,f3,f4,f5".split(",")
SEQUENCE = [{"id": "open", "pause": 0.4}]
SEQUENCE += [{"id": i, "voice": f"voice/{i}.mp3", "gap": 0.5} for i in IDS[:-1]]
SEQUENCE += [{"id": IDS[-1], "voice": f"voice/{IDS[-1]}.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

assert [len(cues[c]["pauses"]) for c in ("f1", "f2", "f4", "f5")] == [1, 3, 2, 1], "pause layout changed"
E = dict(
    big=S0("f1") + 0.1, fib=P("f1", 0, 1),                                   # "One divided by eighty-nine looks random. | But it hides the Fibonacci numbers."
    row0=P("f2", 0, 1), row1=P("f2", 2, 0) - 0.15, shift=P("f2", 2, 1),     # "Write the Fibonacci numbers: | one, one, ... thirteen. | Shift each one place further to the right."
    sumline=S0("f3"), eq=S0("f3") + 1.4,                                     # "Add them up, and the sum is one over eighty-nine."
    dig0=S0("f4"), dig1=P("f4", 0, 0), follow_digits=P("f4", 0, 1), carry=P("f4", 1, 1) + 0.8,   # "Zero point zero one one two three five eight. | The digits follow Fibonacci, | until thirteen starts to carry over."
    formula=S0("f5"), follow=P("f5", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)

SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
for k in ("big", "fib", "sumline", "formula"):
    sfx(A.sfx_pop(650, 260), E[k], 0.25)
for i in range(7):
    sfx(A.sfx_tick(800 + 90 * i), E["row0"] + (E["row1"] - E["row0"]) * i / 6, 0.2)
for i in range(7):
    sfx(A.sfx_tick(1100), E["dig0"] + (E["dig1"] - E["dig0"]) * i / 6, 0.15)
sfx(A.sfx_tick(700), E["carry"], 0.25)
sfx(A.sfx_ding(1318.5, 1.0), E["eq"], 0.3)
music = A.music_math(total + 0.6, bpm=60, seed=55)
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
