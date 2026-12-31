"""Episode 33 (Math Bites #19): "Math! 2^64 - 1 grains of rice" - timeline + events + sound mix.

Run:  python3 build_audio.py     (or ./make.sh 33_math_chessboard-rice from XX_animations/)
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
    {"id": "r1", "voice": "voice/r1.mp3", "gap": GAP},
    {"id": "r2", "voice": "voice/r2.mp3", "gap": GAP},
    {"id": "r3", "voice": "voice/r3.mp3", "gap": GAP},
    {"id": "r4", "voice": "voice/r4.mp3", "gap": GAP},
    {"id": "r5", "voice": "voice/r5.mp3", "gap": GAP},
    {"id": "r6", "voice": "voice/r6.mp3", "gap": 1.2},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # r1  "A chessboard has sixty-four squares. | One grain of rice on the first, | two on the second, | four on the third."
    board=S0("r1") + 0.05, sq1=P("r1", 0, 1) + 0.5, sq2=P("r1", 1, 1) + 0.4, sq3=P("r1", 2, 1) + 0.35,
    # r2  "Keep doubling on every square."   (the doubling cascade runs from squares 4 to 64 until the middle of r3)
    casc0=S1("r1") + 0.1, casc1=S0("r3") + 0.15,
    # r3  "The last square alone holds more than nine quintillion grains."
    last=S0("r3") + 0.2,
    # r4  "In total, | two to the sixty-fourth minus one. | More than eighteen quintillion grains."
    tot0=S0("r4") + 0.05, formula=P("r4", 0, 1) + 0.05, number=P("r4", 1, 1) + 0.0,
    # r5  "That is hundreds of years of the entire world's rice harvest."
    mass=S0("r5") + 0.15, years=S0("r5") + 1.6,
    # r6  "Doubling beats everything. | Follow for more."
    dbl=S0("r6") + 0.05, follow=P("r6", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
sfx(A.sfx_pop(500, 200), E["board"], 0.25)
for i, t in enumerate((E["sq1"], E["sq2"], E["sq3"])):                              # 1, 2, 4
    sfx(A.sfx_pop(600 + 120 * i, 300), t, 0.3)
for i in range(30):                                                                # the doubling cascade: ticks that climb
    sfx(A.sfx_tick(900 + 45 * i), E["casc0"] + i * (E["casc1"] - E["casc0"]) / 30, 0.15)
sfx(A.sfx_ding(1318.5, 1.0), E["last"] + 0.1, 0.4)
sfx(A.sfx_pop(500, 900), E["tot0"], 0.25); sfx(A.sfx_pop(900, 300), E["formula"], 0.3)
for i in range(10):                                                                # the long number is typed out
    sfx(A.sfx_tick(1400 + 60 * i), E["number"] + i * 0.12, 0.2)
sfx(A.sfx_pop(500, 200), E["mass"], 0.25); sfx(A.sfx_ding(1175, 1.0), E["years"] + 0.1, 0.4)
sfx(A.sfx_pop(500, 900), E["dbl"], 0.25)
sfx(A.sfx_pop(), E["follow"], 0.4)

music = A.music_math(total + 0.6, bpm=58, seed=33)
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
