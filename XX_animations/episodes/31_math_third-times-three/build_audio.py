"""Episode 31 (Math Bites #17): "Math! 1/3 + 1/3 + 1/3 = 0.9999?" - timeline + events + sound mix.

Run:  python3 build_audio.py     (or ./make.sh 31_math_third-times-three from XX_animations/)
Voice lines (audio/voice/the voice lines.mp3, texts in voice_lines.json) are generated once and not touched here.
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

GAP = 0.6
SEQUENCE = [
    {"id": "open", "pause": 0.5},
    {"id": "t1", "voice": "voice/t1.mp3", "gap": GAP},
    {"id": "t2", "voice": "voice/t2.mp3", "gap": GAP},
    {"id": "t3", "voice": "voice/t3.mp3", "gap": GAP},
    {"id": "t4", "voice": "voice/t4.mp3", "gap": GAP},
    {"id": "t5", "voice": "voice/t5.mp3", "gap": GAP},
    {"id": "t6", "voice": "voice/t6.mp3", "gap": 1.2},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # t1  "One third plus one third plus one third. | That is one."
    pies=[S0("t1") + 0.1, S0("t1") + 0.6, S0("t1") + 1.1], one=P("t1", 0, 1) + 0.02,
    # t2  "But write it as decimals, | and you get zero point nine nine nine nine?"
    dec1=S0("t2") + 0.15, dec2=S0("t2") + 0.55, dec3=S0("t2") + 0.95, sum9=P("t2", 0, 1) + 0.6, q=S1("t2") - 0.5,
    # t3  "Divide one by three. | The remainder is always one, so the threes never stop."
    div0=S0("t3") + 0.15, rows0=P("t3", 0, 1) + 0.05, row_dt=0.4,
    # t4  "Every finite version falls short, | by one tenth, | one hundredth, | one thousandth."
    gap1=S0("t4") + 0.3, gap2=P("t4", 0, 1) + 0.02, gap3=P("t4", 1, 1) + 0.02, gap4=S1("t4") - 1.0, gap5=S1("t4") - 0.35,
    # t5  "Only the endless version is exact. | Infinitely many nines equals one."
    endless=S0("t5") + 0.1, eq=P("t5", 0, 1) + 0.02,
    # t6  "Follow for more."
    follow=S0("t6") - 0.05,
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
for t in E["pies"]:
    sfx(A.sfx_pop(600, 250), t, 0.3)
sfx(A.sfx_ding(1318.5, 1.0), E["one"] + 0.05, 0.45)                                # = 1
for t in (E["dec1"], E["dec2"], E["dec3"]):
    sfx(A.sfx_pop(700, 280), t, 0.25)
sfx(A.sfx_ding(1175, 0.8), E["sum9"] + 0.1, 0.35)
sfx(A.sfx_pop(500, 200), E["q"], 0.25)
for i in range(9):                                                                 # the division goes on
    sfx(A.sfx_tick(1200 + 60 * i), E["rows0"] + i * E["row_dt"], 0.22)
for t in (E["gap1"], E["gap2"], E["gap3"], E["gap4"], E["gap5"]):                  # the gap shrinks
    sfx(A.sfx_pop(900, 300), t, 0.25)
sfx(A.sfx_pop(500, 900), E["endless"], 0.25)
sfx(A.sfx_ding(1318.5, 1.2), E["eq"] + 0.1, 0.5)
sfx(A.sfx_pop(), E["follow"], 0.4)

music = A.music_math(total + 0.6, bpm=58, seed=31)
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
