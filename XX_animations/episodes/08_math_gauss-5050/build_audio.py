"""Episode 08 (Math Bites #6): "Gauss and 5050" - timeline + events + sound mix.

Run:  python3 build_audio.py
Voice lines (audio/voice/h1..h5.mp3, texts in voice_lines.json) are NOT regenerated here.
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
    {"id": "h1", "voice": "voice/h1.mp3", "gap": GAP},
    {"id": "h2", "voice": "voice/h2.mp3", "gap": GAP},
    {"id": "h3", "voice": "voice/h3.mp3", "gap": GAP},
    {"id": "h4", "voice": "voice/h4.mp3", "gap": GAP},
    {"id": "h5", "voice": "voice/h5.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)

E = dict(
    # h1  "Add up every number from one to one hundred. | Fast."
    fast=P("h1", 0, 1),
    # h2  "The story goes that nine-year-old Gauss did it in seconds. | One plus one hundred | is one hundred one."
    row_in=at("h2", 0.2), gauss=at("h2", 1.3), arc1=P("h2", 0, 1), lab1=P("h2", 1, 1) + 0.35,
    # h3  "Two plus ninety-nine: | one hundred one. | Three plus ninety-eight: | one hundred one."
    arc2=at("h3", 0.15), lab2=P("h3", 0, 1) + 0.2, arc3=P("h3", 1, 1), lab3=P("h3", 2, 1) + 0.2,
    # h4  "Fifty pairs, | each worth one hundred one. | Fifty times one hundred one is five thousand fifty."
    fill=at("h4", 0.1), each=P("h4", 0, 1), e50=P("h4", 1, 1), e101=P("h4", 1, 1) + 0.75, e5050=P("h4", 1, 1) + 1.65,
    # h5  "In general: | n times n plus one, divided by two. | Follow for more."
    stair=at("h5", 0.05), rot=P("h5", 0, 1), form=P("h5", 0, 1) + 0.9, half=P("h5", 0, 1) + 1.7,
    gen=P("h5", 1, 0) + 0.1, follow=P("h5", 1, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                  # hook
sfx(A.sfx_pop(500, 200), E["fast"] + 0.1, 0.5)
for i in range(7):                                                   # the row of numbers pops in
    sfx(A.sfx_pop(560 + 60 * i, 240), E["row_in"] + 0.2 + i * 0.12, 0.4)
sfx(A.sfx_tick(1800), E["arc1"], 0.5)
sfx(A.sfx_ding(1046.5, 1.0), E["lab1"] + 0.35, 0.5)
sfx(A.sfx_tick(1900), E["arc2"], 0.5)
sfx(A.sfx_ding(1175, 1.0), E["lab2"] + 0.3, 0.5)
sfx(A.sfx_tick(2000), E["arc3"], 0.5)
sfx(A.sfx_ding(1318.5, 1.0), E["lab3"] + 0.3, 0.5)
for k in range(8):                                                   # the remaining arcs fill in quickly
    sfx(A.sfx_tick(1500 + 140 * k), E["fill"] + k * 0.09, 0.35)
sfx(A.sfx_pop(900, 300), E["each"], 0.45)
sfx(A.sfx_pop(), E["e50"], 0.45)
sfx(A.sfx_pop(900, 300), E["e101"], 0.45)
sfx(A.sfx_ding(1568, 1.6), cues["h4"]["speech"][1] + 0.1, 0.7)       # after "five thousand fifty"
for i in range(6):                                                   # staircase rows
    sfx(A.sfx_pop(520 + 50 * i, 220), E["stair"] + 0.05 + i * 0.08, 0.3)
sfx(A.sfx_pop(900, 300), E["rot"], 0.5)
sfx(A.sfx_pop(), E["form"], 0.45)
sfx(A.sfx_pop(1000, 300), E["half"], 0.45)
sfx(A.sfx_ding(1318.5, 1.2), E["gen"] + 0.15, 0.55)
sfx(A.sfx_pop(), E["follow"], 0.5)

music = A.music_math(total + 0.6, bpm=58, seed=8)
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
