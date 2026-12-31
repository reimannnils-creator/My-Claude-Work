"""Episode 21 (Math Bites #11): "Fibonacci and the golden ratio" - timeline + events + sound mix.

Run:  python3 build_audio.py     (or ./make.sh 21_math_fibonacci-golden-ratio from XX_animations/)
Voice lines (audio/voice/f1..f5.mp3, texts in voice_lines.json) are generated once and not touched here.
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
    {"id": "f1", "voice": "voice/f1.mp3", "gap": GAP},
    {"id": "f2", "voice": "voice/f2.mp3", "gap": GAP},
    {"id": "f3", "voice": "voice/f3.mp3", "gap": GAP},
    {"id": "f4", "voice": "voice/f4.mp3", "gap": GAP},
    {"id": "f5", "voice": "voice/f5.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)

E = dict(
    # f1  "One plus one is two. | One plus two is three. | Keep adding the last two numbers."
    #     the eleven Fibonacci boxes: 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89
    boxes=[0.55, 0.85, 1.38, P("f1", 1, 0) - 0.1, P("f1", 1, 1) + 0.12, P("f1", 1, 1) + 0.42, P("f1", 1, 1) + 0.72,
           P("f1", 1, 1) + 1.02, P("f1", 1, 1) + 1.32, P("f1", 1, 1) + 1.62, P("f1", 1, 1) + 1.92],
    # f2  "Draw a square for every number, | and they lock together into a spiral."
    squares0=at("f2", 0.12), square_dt=0.17, spiral0=P("f2", 0, 1) + 0.02, spiral1=cues["f2"]["speech"][1] + 0.1,
    # f3  "Now divide each number by the one before it. | The answers swing back and forth, | then settle on one point six one eight. | The golden ratio."
    ratios=[at("f3", 0.45), at("f3", 0.85), at("f3", 1.25), at("f3", 1.65), P("f3", 0, 1) + 0.15, P("f3", 0, 1) + 0.55, P("f3", 0, 1) + 0.95,
            P("f3", 1, 1) + 0.12, P("f3", 1, 1) + 0.42, P("f3", 1, 1) + 0.72, P("f3", 1, 1) + 1.02, P("f3", 1, 1) + 1.32],
    phi_line=P("f3", 1, 1) + 0.9, phi=P("f3", 2, 1) + 0.02,
    # f4  "A sunflower packs its seeds in spirals. | Twenty-one one way, | thirty-four the other. | Both are Fibonacci numbers."
    seeds0=at("f4", 0.1), seeds1=P("f4", 0, 0), arms21=P("f4", 0, 1) + 0.02, arms34=P("f4", 1, 1) + 0.02, both=P("f4", 2, 1) + 0.02,
    # f5  "One simple rule, growing everywhere. | Follow for more."
    rule=at("f5", 0.1), follow=P("f5", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
for i, t in enumerate(E["boxes"]):                                                 # each new Fibonacci number: a tick that climbs
    sfx(A.sfx_tick(1500 + 90 * i), t, 0.3)
for i in range(8):                                                                 # squares click into place
    sfx(A.sfx_pop(520 + 60 * i, 260), E["squares0"] + i * E["square_dt"], 0.3)
for i in range(14):                                                                # the spiral is drawn
    sfx(A.sfx_tick(1000 + 60 * i), E["spiral0"] + i * (E["spiral1"] - E["spiral0"]) / 14, 0.18)
for i, t in enumerate(E["ratios"]):                                                # ratio points
    sfx(A.sfx_pop(560 + 25 * i, 300), t, 0.3)
sfx(A.sfx_ding(1318.5, 1.2), E["phi"] + 0.05, 0.6)                                 # phi
sfx(A.sfx_sparkle(), E["phi"] + 0.4, 0.3)
for i in range(20):                                                                # seeds appear
    sfx(A.sfx_tick(1800 + 25 * i), E["seeds0"] + i * (E["seeds1"] - E["seeds0"]) / 20, 0.12)
sfx(A.sfx_ding(1046.5, 1.0), E["arms21"] + 0.1, 0.5)
sfx(A.sfx_ding(1318.5, 1.0), E["arms34"] + 0.1, 0.5)
sfx(A.sfx_sparkle(), E["both"] + 0.05, 0.4)
sfx(A.sfx_pop(), E["follow"], 0.45)

music = A.music_math(total + 0.6, bpm=58, seed=21)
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
