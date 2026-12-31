"""Episode 10 (Math Bites #8): "Hilbert's hotel" - timeline + events + sound mix.

Run:  python3 build_audio.py
Voice lines (audio/voice/i1..i6.mp3, texts in voice_lines.json) are NOT regenerated here.
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

GAP = 0.6
SEQUENCE = [
    {"id": "open", "pause": 0.9},
    {"id": "i1", "voice": "voice/i1.mp3", "gap": GAP},
    {"id": "i2", "voice": "voice/i2.mp3", "gap": GAP},
    {"id": "i3", "voice": "voice/i3.mp3", "gap": GAP},
    {"id": "i4", "voice": "voice/i4.mp3", "gap": GAP},
    {"id": "i5", "voice": "voice/i5.mp3", "gap": GAP},
    {"id": "i6", "voice": "voice/i6.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)

E = dict(
    # i1  "Imagine a hotel with infinitely many rooms. | And every single room is full."
    guests=0.2, sign=P("i1", 0, 1) + 1.2,
    # i2  "A new guest arrives. | Normally: sorry, | no vacancy. | But Hilbert's hotel has a trick."
    enter=at("i2", 0.1), bump1=at("i2", 1.5), bump2=at("i2", 2.15), trick=P("i2", 1, 1),
    # i3  "Everyone moves one room up. | Room one goes to room two, | room two to room three, and so on, forever."
    wave0=at("i3", 0.5), wave_dt=0.25, wave_d=0.8,
    lab12=at("i3", 1.9), lab23=P("i3", 1, 1) + 0.1, labn=at("i3", 4.55),
    # i4  "Room one is free. | The new guest moves in. | A full hotel, | with a free room."
    free1=at("i4", 0.05), movein=at("i4", 1.4), full_t=P("i4", 1, 1) + 0.2, free_t=P("i4", 1, 1) + 1.0,
    # i5  "Even infinitely many new guests fit. | Everyone moves to double their room number, | and all the odd rooms are free."
    newq=at("i5", 0.15), jump0=P("i5", 0, 1) + 0.1, jump_dt=0.25, jump_d=1.1,
    oddfree=at("i5", 4.6), drop0=at("i5", 5.0), drop_dt=0.12, drop_d=0.8,
    # i6  "Infinity is strange. | Follow for more."
    inf_big=at("i6", 0.05), l1=at("i6", 0.55), l2=at("i6", 1.15), follow=P("i6", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                  # hook
for i in range(6):                                                   # guests settle into their rooms
    sfx(A.sfx_pop(560 + 50 * i, 240), E["guests"] + 0.1 + i * 0.12, 0.4)
sfx(A.sfx_thud(), E["sign"], 0.7)                                    # the NO VACANCY sign lights up
sfx(A.sfx_tick(1800), E["enter"] + 0.5, 0.5)
sfx(A.sfx_thud(0.3, 150, 60), E["bump1"] + 0.12, 0.6)
sfx(A.sfx_thud(0.3, 150, 60), E["bump2"] + 0.12, 0.6)
sfx(A.sfx_sparkle(), cues["i2"]["speech"][1] + 0.1, 0.5)             # after "a trick"
for i in range(6):                                                   # the wave of moving guests
    sfx(A.sfx_tick(1500 + 140 * i), E["wave0"] + i * E["wave_dt"] + 0.2, 0.4)
sfx(A.sfx_pop(900, 300), E["lab12"], 0.4)
sfx(A.sfx_pop(1000, 300), E["lab23"], 0.4)
sfx(A.sfx_ding(1318.5, 1.0), E["labn"] + 0.25, 0.45)
sfx(A.sfx_ding(1046.5, 1.0), E["free1"] + 0.9, 0.5)                  # room one is free
sfx(A.sfx_pop(), E["movein"] + 0.8, 0.5)
sfx(A.sfx_thud(), E["full_t"], 0.6)
sfx(A.sfx_ding(1568, 1.4), cues["i4"]["speech"][1] + 0.1, 0.55)      # a free room
for i in range(6):                                                   # infinitely many new guests queue up
    sfx(A.sfx_pop(620 + 50 * i, 260), E["newq"] + 0.1 + i * 0.12, 0.35)
for i in range(6):                                                   # everyone jumps to double
    sfx(A.sfx_tick(1400 + 150 * i), E["jump0"] + i * E["jump_dt"] + 0.3, 0.4)
sfx(A.sfx_sparkle(), cues["i5"]["speech"][1] + 0.1, 0.4)
for i in range(3):                                                   # the new guests drop into odd rooms
    sfx(A.sfx_pop(700 + 120 * i, 250), E["drop0"] + 0.5 + i * E["drop_dt"], 0.4)
sfx(A.sfx_pop(500, 200), E["inf_big"], 0.5)
sfx(A.sfx_pop(), E["l1"], 0.45)
sfx(A.sfx_pop(900, 300), E["l2"], 0.45)
sfx(A.sfx_pop(), E["follow"], 0.5)

music = A.music_math(total + 0.6, bpm=58, seed=10)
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
