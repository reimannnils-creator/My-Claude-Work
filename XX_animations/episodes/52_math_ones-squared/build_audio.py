"""Episode 52 (Math Bites #27): "Math! 111111111 squared = 12345678987654321" - repunits squared and why (column counting).
Voice: river (ElevenLabs, speed 0.97).

Run:  python3 build_audio.py     (or ./make.sh 52_math_ones-squared from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

IDS = "b1,b2,b3,b4,b5".split(",")
SEQUENCE = [{"id": "open", "pause": 0.4}] + [{"id": i, "voice": f"voice/{i}.mp3", "gap": 0.5} for i in IDS[:-1]]
SEQUENCE += [{"id": IDS[-1], "voice": f"voice/{IDS[-1]}.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731
assert [len(cues[c]["pauses"]) for c in ("b3", "b4", "b5")] == [1, 2, 2], "pause layout changed"
E = dict(
    r2=S0("b1"), r3=S0("b2"),                                # "Eleven times eleven ..."  "One hundred eleven times ..."
    more0=S0("b3"), more1=S1("b3"),                          # rows 4..8 ones
    r9=S0("b4"), count0=S0("b4") + 1.0, count1=P("b4", 0, 0),  # "With nine ones, you get one, two, ... nine, | and back down to one."
    down=P("b4", 1, 1),
    why=P("b5", 0, 1), follow=P("b5", 1, 1),                 # "Why? | Each digit counts how many ones line up in that column. | Follow for more."
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
for k in ("r2", "r3", "r9", "why"):
    sfx(A.sfx_pop(650, 260), E[k], 0.25)
for i in range(5):
    sfx(A.sfx_tick(900 + 120 * i), E["more0"] + (E["more1"] - E["more0"]) * i / 5, 0.2)
sfx(A.sfx_ding(1318.5, 1.0), E["down"] + 0.6, 0.3)
sfx(A.sfx_pop(), E["follow"], 0.4)
music = A.music_math(total + 0.6, bpm=60, seed=52)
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
