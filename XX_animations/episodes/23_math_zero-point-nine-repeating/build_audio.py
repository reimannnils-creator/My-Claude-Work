"""Episode 23 (Math Bites #13): "Is 0.999... equal to 1?" - timeline + events + sound mix.

Run:  python3 build_audio.py     (or ./make.sh 23_math_zero-point-nine-repeating from XX_animations/)
Voice lines (audio/voice/n1..n5.mp3, texts in voice_lines.json) are generated once and not touched here.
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
    {"id": "n1", "voice": "voice/n1.mp3", "gap": GAP},
    {"id": "n2", "voice": "voice/n2.mp3", "gap": GAP},
    {"id": "n3", "voice": "voice/n3.mp3", "gap": GAP},
    {"id": "n4", "voice": "voice/n4.mp3", "gap": GAP},
    {"id": "n5", "voice": "voice/n5.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)

E = dict(
    # n1  "Is zero point nine nine nine, going on forever, equal to one?"
    digits0=0.6, digit_dt=0.22, n_digits=9, eq=cues["n1"]["speech"][1] - 0.85,
    # n2  "Proof one. | One third is zero point three three three. | Multiply by three. | Three thirds is zero point nine nine nine. | And three thirds is just one."
    head1=at("n2", 0.1), third=P("n2", 0, 1) + 0.02, times=P("n2", 1, 1) + 0.02, nines=P("n2", 2, 1) + 0.02, three_thirds=P("n2", 3, 1) + 0.02,
    # n3  "Proof two. | Call it | x. | Ten x is nine point nine nine nine. | Subtract x, and the endless nines cancel. | Nine x equals nine, | so x is one."
    head2=at("n3", 0.1), x=P("n3", 1, 1), ten=P("n3", 2, 1) + 0.02, sub=P("n3", 3, 1) + 0.02, cancel0=P("n3", 3, 1) + 0.6, cancel1=P("n3", 4, 0) - 0.05,
    nine_x=P("n3", 4, 1) + 0.02, x_one=P("n3", 5, 1) + 0.02,
    # n4  "Proof three. | If they were different, | there would be a gap between them. | But the gap shrinks to zero. | No gap means the same number."
    head3=at("n4", 0.1), diff=P("n4", 0, 1) + 0.02, gap=P("n4", 1, 1) + 0.02, rows0=P("n4", 2, 1) + 0.02, rows_dt=0.3, nogap=P("n4", 3, 1) + 0.02,
    # n5  "Two ways to write one. | Follow for more."
    both=at("n5", 0.08), follow=P("n5", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
for i in range(E["n_digits"]):                                                     # the nines pile up
    sfx(A.sfx_tick(1400 + 70 * i), E["digits0"] + i * E["digit_dt"], 0.25)
sfx(A.sfx_ding(1318.5, 1.0), E["eq"] + 0.5, 0.45)                                  # "= 1 ?"
for k, t in enumerate((E["head1"], E["head2"], E["head3"])):
    sfx(A.sfx_pop(700, 300), t + 0.05, 0.25)
sfx(A.sfx_pop(900, 300), E["third"], 0.35)
sfx(A.sfx_pop(520, 220), E["times"], 0.35)
for i in range(8):                                                                 # 3 x 3 = 9 in every place
    sfx(A.sfx_tick(1300 + 80 * i), E["nines"] + 0.1 + i * 0.1, 0.25)
sfx(A.sfx_ding(1046.5, 1.0), E["three_thirds"] + 0.1, 0.5)
sfx(A.sfx_pop(900, 300), E["x"] + 0.05, 0.3)
sfx(A.sfx_pop(900, 300), E["ten"], 0.35)
sfx(A.sfx_pop(520, 220), E["sub"], 0.35)
for i in range(8):                                                                 # the nines cancel
    sfx(A.sfx_tick(2200 - 90 * i), E["cancel0"] + i * (E["cancel1"] - E["cancel0"]) / 8, 0.2)
sfx(A.sfx_ding(1046.5, 1.0), E["nine_x"] + 0.1, 0.45)
sfx(A.sfx_ding(1318.5, 1.2), E["x_one"] + 0.1, 0.55)
sfx(A.sfx_pop(900, 300), E["diff"], 0.3)
sfx(A.sfx_thud(0.25, 150, 70), E["gap"] + 0.05, 0.4)
for i in range(5):
    sfx(A.sfx_tick(1500 - 100 * i), E["rows0"] + i * E["rows_dt"], 0.3)
sfx(A.sfx_ding(1318.5, 1.2), E["nogap"] + 0.1, 0.55)
sfx(A.sfx_sparkle(), E["both"] + 0.5, 0.35)
sfx(A.sfx_pop(), E["follow"], 0.45)

music = A.music_math(total + 0.6, bpm=58, seed=23)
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
