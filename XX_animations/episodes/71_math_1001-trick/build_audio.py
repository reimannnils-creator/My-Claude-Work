"""Episode 71 (Math Bites #36): "The 1001 trick" - write any three-digit number twice (472472) and divide by 7, 11 and 13: you get the number back, because 7 x 11 x 13 = 1001 and
writing a number twice multiplies it by 1001 (abc abc = abc x 1000 + abc = abc x 1001). Voices: river (narrator) + honey (stickman).

Run:  python3 build_audio.py     (or ./make.sh 71_math_1001-trick from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

# the numbers shown in the video, computed (nothing is typed in by hand): 472472 / 7 = 67496, / 11 = 6136, / 13 = 472
assert 7 * 11 * 13 == 1001 and 472 * 1001 == 472472 and 472472 // 7 == 67496 and 67496 // 11 == 6136 and 6136 // 13 == 472
assert all(int(f"{n}{n}") == n * 1001 and (n * 1001) % (7 * 11 * 13) == 0 for n in range(100, 1000)), "every 3-digit number written twice is n x 1001"

IDS = "m1,m2,m3,m4,m5,m6,m7".split(",")
SEQUENCE = [{"id": "open", "pause": 0.05}]
SEQUENCE += [{"id": i, "voice": f"voice/{i}.mp3", "gap": 0.3} for i in IDS[:-1]]
SEQUENCE += [{"id": IDS[-1], "voice": f"voice/{IDS[-1]}.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

assert [len(cues[c]["pauses"]) for c in ("m5", "m6", "m7")] == [1, 2, 1], "pause layout changed"
E = dict(
    pick=S0("m1"), d1=S0("m2") + 0.05, twice=S0("m3") + 0.1,                               # m1 "Pick any three-digit number."  m2 honey "Four seven two."  m3 "Write it twice."
    op7=S0("m4") + 0.75, op11=S0("m4") + 1.5, op13=S0("m4") + 2.1, wow=S0("m5"),            # m4 "Now divide by seven, then eleven, then thirteen."  m5 honey "Wait. What?!"
    explain=S0("m6") - 0.05, eq1=S0("m6") + 0.3, eq1b=P("m6", 0, 0) - 1.1, eq2=P("m6", 0, 1), eq2b=P("m6", 1, 1),   # m6 "Because 7 x 11 x 13 is 1001. | And writing a number twice | multiplies it by 1001."
    prompt=S0("m7"), sub=P("m7", 0, 1),                                                    # m7 "Which number did you pick? | Comment it, | and subscribe!"
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)

SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


for k in range(3):
    sfx(A.sfx_tick(1500 + 200 * k), E["d1"] + k * 0.25, 0.18)                               # the digits of the number are typed
sfx(A.sfx_pop(650, 260), E["twice"], 0.22)
for k, key in enumerate(("op7", "op11", "op13")):
    sfx(A.sfx_pop(500 + 120 * k, 220), E[key], 0.2)
sfx(A.sfx_sparkle(1318.5, 5, 0.06), E["wow"] + 0.5, 0.2)
sfx(A.sfx_ding(1318.5, 1.0), E["op13"] + 0.45, 0.2)
for key in ("eq1b", "eq2"):
    sfx(A.sfx_pop(650, 260), E[key], 0.2)
sfx(A.sfx_ding(1318.5, 1.0), E["eq2b"] + 0.3, 0.2)
sfx(A.sfx_pop(650, 260), E["prompt"], 0.22)
sfx(A.sfx_ding(784, 0.8), E["sub"] + 1.1, 0.25)
music = A.music_math(total + 0.6, bpm=70, seed=71)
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
