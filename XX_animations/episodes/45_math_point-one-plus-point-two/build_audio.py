"""Episode 45 (Math Bites #23): "Math! 0.1 + 0.2 is not 0.3" (binary floating point) - timeline + events + sound mix. Voice: river (ElevenLabs, speed 0.97).

Run:  python3 build_audio.py     (or ./make.sh 45_math_point-one-plus-point-two from XX_animations/)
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
    SEQUENCE.append({"id": f"b{i}", "voice": f"voice/b{i}.mp3", "gap": GAP})
SEQUENCE += [{"id": "b5", "voice": "voice/b5.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # b1 "Ask a computer: | zero point one | plus zero point two."
    n1=P("b1", 0, 1), n2=P("b1", 1, 1), eq=S1("b1") + 0.15,
    # b2 "It answers zero point three, | and then a four, far behind the decimal point."   (0.30000000000000004, the 4 in red)
    ans=S0("b2") + 1.5, zeros0=S0("b2") + 1.9, zeros1=P("b2", 0, 0), four=P("b2", 0, 1) + 0.05, check=S1("b2") - 0.35,
    # b3 "Because zero point one never ends in binary. | It repeats forever, | just like one third in decimals."
    bits0=S0("b3") + 0.2, bits1=P("b3", 0, 0), repeat=P("b3", 0, 1), third=P("b3", 1, 1),
    # b4 "The computer has to cut it off. | Two tiny errors add up."
    d1=S0("b4") + 0.2, d2=S0("b4") + 0.9, d3=P("b4", 0, 1), d4=P("b4", 0, 1) + 0.9,
    # b5 "So never compare decimals with equals. | Follow for more."
    e0=S0("b5") + 0.1, cross=S0("b5") + 1.2, fix=P("b5", 0, 0), follow=P("b5", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
sfx(A.sfx_pop(700, 280), E["n1"], 0.3); sfx(A.sfx_pop(600, 260), E["n2"], 0.3); sfx(A.sfx_pop(500, 900), E["eq"], 0.25)
sfx(A.sfx_pop(700, 280), E["ans"], 0.3)
for i in range(14):
    sfx(A.sfx_tick(1400 + 20 * i), E["zeros0"] + (E["zeros1"] - E["zeros0"]) * i / 14, 0.1)
sfx(A.sfx_ding(1568, 0.9), E["four"], 0.4); sfx(A.sfx_thud(0.25, 150, 70), E["check"], 0.25)
for i in range(26):                                                                # the bits
    sfx(A.sfx_tick(1000 + 30 * (i % 4)), E["bits0"] + (E["bits1"] - E["bits0"]) * i / 26, 0.08)
sfx(A.sfx_ding(1175, 0.8), E["repeat"], 0.3); sfx(A.sfx_pop(600, 250), E["third"], 0.3)
for k in ("d1", "d2", "d3", "d4"):
    sfx(A.sfx_pop(700, 280), E[k], 0.25)
sfx(A.sfx_pop(600, 250), E["e0"], 0.25); sfx(A.sfx_thud(0.25, 150, 70), E["cross"], 0.3); sfx(A.sfx_ding(1318.5, 1.0), E["fix"], 0.35)
sfx(A.sfx_pop(), E["follow"], 0.4)

music = A.music_math(total + 0.6, bpm=58, seed=45)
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
