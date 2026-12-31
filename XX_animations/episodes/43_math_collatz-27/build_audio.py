"""Episode 43 (Math Bites #21): "Math! Collatz: 27 takes 111 steps" - timeline + events + sound mix. Voice: river (ElevenLabs, speed 0.97).

Run:  python3 build_audio.py     (or ./make.sh 43_math_collatz-27 from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

GAP = 0.4
SEQUENCE = [{"id": "open", "pause": 0.5}]
for i in range(1, 5):
    SEQUENCE.append({"id": f"c{i}", "voice": f"voice/c{i}.mp3", "gap": GAP})
SEQUENCE += [{"id": "c5", "voice": "voice/c5.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # c1 "Pick any number. | If it's even, | halve it. | If it's odd, triple it and add one."
    even=P("c1", 0, 1), odd=P("c1", 2, 1), demo0=P("c1", 2, 1) + 0.1,
    # c2 "Start with twenty-seven."
    big=S0("c2"),
    # c3 "It climbs and climbs, | all the way up to nine thousand two hundred thirty-two."   (the chart climbs to the peak at step 77)
    up0=S0("c3") + 0.3, peak=S1("c3") - 0.45,
    # c4 "Then it crashes down, and after one hundred eleven steps, | it reaches one."
    down0=S0("c4"), down1=P("c4", 0, 0), one=P("c4", 0, 1),
    # c5 "Does every number end at one? | Nobody knows. | Follow for more."
    q=S0("c5"), nobody=P("c5", 0, 1), follow=P("c5", 1, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
sfx(A.sfx_pop(700, 280), E["even"], 0.3); sfx(A.sfx_pop(500, 250), E["odd"], 0.3)
for i in range(9):
    sfx(A.sfx_tick(1200 + 70 * i), E["demo0"] + 0.15 * i, 0.2)                     # the small demo
sfx(A.sfx_pop(600, 250), E["big"], 0.35)
for i in range(78):                                                                # the climb: a tick per step, rising
    sfx(A.sfx_tick(900 + 18 * i), E["up0"] + (E["peak"] - E["up0"]) * i / 78, 0.1)
sfx(A.sfx_ding(1568, 1.0), E["peak"], 0.4)
for i in range(34):                                                                # the fall: falling ticks
    sfx(A.sfx_tick(2400 - 40 * i), E["down0"] + (E["down1"] - E["down0"]) * i / 34, 0.1)
sfx(A.sfx_ding(1318.5, 1.2), E["one"], 0.5)
sfx(A.sfx_pop(500, 900), E["q"], 0.25)
sfx(A.sfx_pop(), E["follow"], 0.4)

music = A.music_math(total + 0.6, bpm=58, seed=43)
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
