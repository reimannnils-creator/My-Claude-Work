"""Episode 90 (Math Bites #37): "Hilbert's Hotel Part 2: infinitely many buses" - timeline + events + sound mix.

Answer to the comment of @Biko_FF-11 under episode 10 ("what if infinity buses ... each have infinity guests").
Run:  python3 build_audio.py
Voice lines (audio/voice/h0..h7.mp3, texts in voice_lines.json, voice river 0.97) are NOT regenerated here.
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

GAP = 0.5
SEQUENCE = [
    {"id": "open", "pause": 0.3},
    {"id": "h0", "voice": "voice/h0.mp3", "gap": GAP},
    {"id": "h1", "voice": "voice/h1.mp3", "gap": GAP},
    {"id": "h2", "voice": "voice/h2.mp3", "gap": 0.8},
    {"id": "h3", "voice": "voice/h3.mp3", "gap": GAP},
    {"id": "h4", "voice": "voice/h4.mp3", "gap": GAP},
    {"id": "h5", "voice": "voice/h5.mp3", "gap": GAP},
    {"id": "h6", "voice": "voice/h6.mp3", "gap": GAP},
    {"id": "h7", "voice": "voice/h7.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)

E = dict(
    # h0 "You asked: | what if infinitely many buses arrive, | each with infinitely many guests?"
    bus0=at("h0", 1.0), bus_dt=0.28, each=P("h0", 1, 1),
    # h1 "The hotel is full. | First, every guest moves to room | two to the power of their room number."
    full=at("h1", 0.05), rule=at("h1", 3.05), move=at("h1", 3.6), move_d=1.1,
    # h2 "Room one goes to two, | room two to four, | room three to eight."
    tr1=at("h2", 0.25), tr2=P("h2", 0, 1), tr3=P("h2", 1, 1),
    # h3 "Bus one gets the powers of three: | three, nine, twenty-seven."
    bus1=at("h3", 0.05), d3=P("h3", 0, 1) - 0.05, d9=P("h3", 0, 1) + 0.5, d27=P("h3", 0, 1) + 0.85,
    # h4 "Bus two gets the powers of five. | Every bus gets its own prime."
    bus2=at("h4", 0.05), d5=at("h4", 1.05), d25=at("h4", 1.4), own=P("h4", 0, 1), prime0=P("h4", 0, 1) + 0.1, prime_dt=0.14,
    # h5 "Powers of different primes never collide, | so everyone gets a room."
    forms=at("h5", 0.1), check=P("h5", 0, 1) + 0.55,
    # h6 "And rooms like six, ten and twelve even stay empty!"
    empty=at("h6", 0.05), e6=at("h6", 0.7), e10=at("h6", 1.0), e12=at("h6", 1.45), allempty=at("h6", 2.0),
    # h7 "Infinitely many buses, | and the full hotel still has room. | Follow for more!"
    fin=at("h7", 0.05), still=P("h7", 0, 1) + 0.15, follow=P("h7", 1, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.05, 0.7)                                  # hook: the comment card
for i in range(3):                                                    # buses roll in
    sfx(A.sfx_whoosh(0.45, 250, 2200), E["bus0"] + i * E["bus_dt"], 0.35)
sfx(A.sfx_sparkle(), E["each"] + 0.1, 0.4)                            # infinitely many guests in each
for i in range(6):                                                    # the full hotel appears row by row
    sfx(A.sfx_pop(560 + 50 * i, 240), E["full"] + 0.1 + i * 0.12, 0.35)
sfx(A.sfx_thud(), E["full"] + 0.8, 0.6)
sfx(A.sfx_ding(1046.5, 1.0), E["rule"], 0.45)                         # rule n -> 2^n
sfx(A.sfx_whoosh(0.9, 300, 3000), E["move"], 0.4)                     # everyone moves at once
for i, k in enumerate(["tr1", "tr2", "tr3"]):                         # 1->2, 2->4, 3->8
    sfx(A.sfx_tick(1500 + 200 * i), E[k] + 0.55, 0.45)
for i, k in enumerate(["d3", "d9", "d27"]):                           # bus 1 drops into 3, 9, 27
    sfx(A.sfx_pop(700 + 100 * i, 260), E[k] + 0.42, 0.45)
for i, k in enumerate(["d5", "d25"]):                                 # bus 2 drops into 5, 25
    sfx(A.sfx_pop(760 + 100 * i, 260), E[k] + 0.42, 0.45)
for i in range(8):                                                    # every bus its own prime
    sfx(A.sfx_tick(1400 + 110 * i), E["prime0"] + i * E["prime_dt"] + 0.4, 0.3)
sfx(A.sfx_ding(1318.5, 1.0), E["forms"] + 0.2, 0.35)
sfx(A.sfx_sparkle(), E["check"], 0.5)                                 # everyone gets a room
for k in ["e6", "e10", "e12"]:                                        # empty rooms 6, 10, 12
    sfx(A.sfx_thud(0.3, 150, 60), E[k], 0.5)
sfx(A.sfx_pop(500, 200), E["fin"], 0.45)
sfx(A.sfx_ding(1568, 1.4), E["still"], 0.5)
sfx(A.sfx_pop(), E["follow"], 0.5)

music = A.music_math(total + 0.6, bpm=60, seed=90)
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
