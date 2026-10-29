"""Episode 22 (Math Bites #12): "The Monty Hall problem" - timeline + events + sound mix.

Run:  python3 build_audio.py     (or ./make.sh 22_math_monty-hall from XX_animations/)
Voice lines (audio/voice/m1..m5.mp3, texts in voice_lines.json) are generated once and not touched here.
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
    {"id": "m1", "voice": "voice/m1.mp3", "gap": GAP},
    {"id": "m2", "voice": "voice/m2.mp3", "gap": GAP},
    {"id": "m3", "voice": "voice/m3.mp3", "gap": GAP},
    {"id": "m4", "voice": "voice/m4.mp3", "gap": GAP},
    {"id": "m5", "voice": "voice/m5.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)

E = dict(
    # m1  "Three doors. | A car hides behind one, | goats behind the other two. | You pick door one."
    doors=[0.62, 0.86, 1.10], legend=P("m1", 0, 1) + 0.1, pick=P("m1", 2, 1) + 0.05,
    # m2  "The host knows where the car is. | He opens a door with a goat. | Do you stay, or switch?"
    host=at("m2", 0.15), open=P("m2", 0, 1) + 0.05, buttons=P("m2", 1, 1) + 0.05,
    # m3  "Switch. | Your first pick was right one time in three, | and that never changes. | The other two thirds are now stacked on one door."
    switch=at("m3", 0.02), cases=[P("m3", 0, 1) + 0.15, P("m3", 0, 1) + 0.85, P("m3", 0, 1) + 1.55], totals=P("m3", 1, 1) + 0.15,
    bars=P("m3", 2, 1) + 0.05, merge=P("m3", 2, 1) + 0.9,
    # m4  "Let's play a thousand games. | Always stay, and you win about one third. | Always switch, and you win about two thirds."
    sim0=at("m4", 0.25), sim1=P("m4", 0, 1) + 1.6, pct_stay=P("m4", 1, 0) - 0.5, pct_switch=cues["m4"]["speech"][1] - 0.55,
    # m5  "The host's choice is information. | Switching doubles your chances. | Follow for more."
    info=at("m5", 0.1), double=P("m5", 0, 1) + 0.1, follow=P("m5", 1, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
for i, t in enumerate(E["doors"]):                                                 # three doors appear
    sfx(A.sfx_pop(520 + 80 * i, 260), t, 0.35)
sfx(A.sfx_pop(900, 300), E["legend"], 0.3)
sfx(A.sfx_ding(1046.5, 1.0), E["pick"], 0.5)                                       # your pick
sfx(A.sfx_pop(500, 200), E["host"], 0.3)
sfx(A.sfx_thud(0.25, 150, 70), E["open"] + 0.1, 0.5)                               # the host opens a door
sfx(A.sfx_pop(), E["buttons"], 0.4)
sfx(A.sfx_ding(1318.5, 1.0), E["switch"] + 0.55, 0.45)                             # "Switch."
for i, t in enumerate(E["cases"]):
    sfx(A.sfx_tick(1500 + 120 * i), t, 0.3)
sfx(A.sfx_pop(900, 300), E["totals"], 0.4)
sfx(A.sfx_pop(500, 200), E["bars"], 0.35)
sfx(A.sfx_sparkle(), E["merge"] + 0.35, 0.3)
for i in range(18):                                                                # the thousand games are played
    sfx(A.sfx_tick(1200 + 40 * i), E["sim0"] + i * (E["sim1"] - E["sim0"]) / 18, 0.14)
sfx(A.sfx_ding(784, 1.0), E["pct_stay"] + 0.1, 0.5)
sfx(A.sfx_ding(1318.5, 1.0), E["pct_switch"] + 0.1, 0.5)
sfx(A.sfx_pop(500, 200), E["info"], 0.35)
sfx(A.sfx_sparkle(), E["double"] + 0.05, 0.4)
sfx(A.sfx_pop(), E["follow"], 0.45)

music = A.music_math(total + 0.6, bpm=58, seed=22)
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
