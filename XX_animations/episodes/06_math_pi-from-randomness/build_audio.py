"""Episode 06 (Math Bites #4): "Pi from randomness" - timeline + events + sound mix.

Run:  python3 build_audio.py
Voice lines (audio/voice/z1..z6.mp3, texts in voice_lines.json) are NOT regenerated here.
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
    {"id": "z1", "voice": "voice/z1.mp3", "gap": GAP},
    {"id": "z2", "voice": "voice/z2.mp3", "gap": GAP},
    {"id": "z3", "voice": "voice/z3.mp3", "gap": GAP},
    {"id": "z4", "voice": "voice/z4.mp3", "gap": GAP},
    {"id": "z5", "voice": "voice/z5.mp3", "gap": GAP},
    {"id": "z6", "voice": "voice/z6.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
# pause helper: P(cue, index, 0|1) = start|end of the index-th detected pause (absolute seconds)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731

DART_DT = 0.7   # the first ten darts land one by one, 0.7 s apart

E = dict(
    # z1  "Here is a way to find pi with no circles to measure. | Just luck."
    luck=P("z1", 0, 1),
    # z2  "Take a square with a quarter circle inside. | Now throw darts at it, | completely at random."
    square=at("z2", 0.1), arc=at("z2", 1.0), darts_t0=P("z2", 0, 1), dart_dt=DART_DT,
    # z3  "Count the darts that land inside the circle. | Divide by all the darts, | and multiply by four."
    r_inside=at("z3", 1.2), r_div=P("z3", 0, 1), r_mult=P("z3", 1, 1), r_res=P("z3", 1, 1) + 1.0,
    # z4  "Ten darts | : a rough guess. | A thousand darts: getting closer. | Twenty thousand: very close to three point one four."
    n10=P("z4", 0, 0), ramp1_a=P("z4", 2, 1) + 0.05, n1000=P("z4", 2, 1) + 0.72,
    ramp2_a=P("z4", 3, 1) + 0.1, n20000=P("z4", 3, 1) + 0.95,
    # z5  "Why does it work? | The quarter circle covers exactly pi over four of the square. | So the darts have to find pi."
    why=at("z5", 0.1), shade=P("z5", 0, 1), pi4=P("z5", 0, 1) + 0.5, find=P("z5", 1, 1),
    # z6  "Pi, from pure luck. | Follow for more."
    pi_big=at("z6", 0.05), values=at("z6", 0.55), follow=P("z6", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                 # hook
sfx(A.sfx_ding(1046.5, 1.0), E["luck"] + 0.5, 0.6)                  # "just luck" (after the word)
sfx(A.sfx_pop(900, 300), E["square"], 0.5)
sfx(A.sfx_pop(600, 250), E["arc"] + 0.9, 0.4)
for i in range(10):                                                 # the first ten darts, a soft tick each
    sfx(A.sfx_tick(1500 + 90 * i), E["darts_t0"] + i * DART_DT + 0.22, 0.5)
sfx(A.sfx_pop(900, 300), E["r_inside"], 0.45)
sfx(A.sfx_pop(760, 260), E["r_div"], 0.45)
sfx(A.sfx_pop(1000, 300), E["r_mult"], 0.45)
sfx(A.sfx_ding(1318.5, 1.0), cues["z3"]["speech"][1] + 0.15, 0.5)   # after the last word
sfx(A.sfx_pop(), E["n10"] + 0.25, 0.4)
for k in range(7):                                                  # rising ticks while darts pile up (tonal)
    sfx(A.sfx_tick(1400 + 160 * k), E["ramp1_a"] + k * 0.1, 0.35)
sfx(A.sfx_ding(1046.5, 1.0), E["n1000"] + 0.6, 0.5)
for k in range(8):
    sfx(A.sfx_tick(1600 + 150 * k), E["ramp2_a"] + k * 0.1, 0.35)
sfx(A.sfx_ding(1568, 1.4), E["n20000"] + 0.55, 0.6)
sfx(A.sfx_pop(900, 300), E["shade"], 0.5)
sfx(A.sfx_ding(1046.5, 1.0), E["pi4"] + 0.8, 0.45)
sfx(A.sfx_ding(1318.5, 1.2), E["find"] + 0.3, 0.55)
sfx(A.sfx_pop(500, 200), E["pi_big"], 0.5)
sfx(A.sfx_ding(1568, 1.4), E["values"] + 0.7, 0.55)
sfx(A.sfx_pop(), E["follow"], 0.5)

music = A.music_math(total + 0.6, bpm=58, seed=6)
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
