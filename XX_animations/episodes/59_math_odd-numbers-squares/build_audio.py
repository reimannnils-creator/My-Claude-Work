"""Episode 59 (Math Bites #30): "Math! Odd numbers add up to squares" - 1+3+5+7 = 16 = 4^2, shown with L-shaped borders. Voice: river (ElevenLabs, speed 0.97).

Run:  python3 build_audio.py     (or ./make.sh 59_math_odd-numbers-squares from XX_animations/)
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

IDS = "q1,q2,q3,q4,q5".split(",")
SEQUENCE = [{"id": "open", "pause": 0.4}]
SEQUENCE += [{"id": i, "voice": f"voice/{i}.mp3", "gap": 0.5} for i in IDS[:-1]]
SEQUENCE += [{"id": IDS[-1], "voice": f"voice/{IDS[-1]}.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

assert [len(cues[c]["pauses"]) for c in ("q1", "q2", "q3", "q4", "q5")] == [1, 1, 5, 2, 3], "pause layout changed"
E = dict(
    sum=S0("q1") + 0.1, sq4=P("q1", 0, 1),                                  # "One plus three plus five plus seven equals sixteen. | That is four squared."
    tab=S0("q2"), tab1=P("q2", 0, 1),                                        # "Add the first odd numbers, | and you always get a square number."
    sq1=P("q3", 0, 1), l3=P("q3", 1, 1), sz2=P("q3", 4, 1),                  # "Why? | Start with one square. | Add an L-shaped border of three squares: | now it is a two by two square."
    l5=S0("q4") + 0.1, sz3=P("q4", 0, 1), l7=P("q4", 1, 1), sz4=P("q4", 1, 1) + 1.4,   # "Add an L of five: | three by three. | An L of seven: four by four."
    two=S0("q5"), formula=P("q5", 0, 1), follow=P("q5", 2, 1),               # "Each new L has exactly two more squares ... | ... | Follow for more."
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)

SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
for k in ("sum", "sq4", "tab", "sq1", "l3", "l5", "l7", "two", "formula"):
    sfx(A.sfx_pop(650, 260), E[k], 0.25)
for k in ("sz2", "sz3", "sz4"):
    sfx(A.sfx_ding(1046.5, 0.8), E[k], 0.3)
music = A.music_math(total + 0.6, bpm=60, seed=59)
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
