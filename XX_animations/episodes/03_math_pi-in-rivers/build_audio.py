"""Episode 03 (Math, calm): "pi in rivers" - timeline + events + sound mix.

Run:  python3 build_audio.py
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

GAP = 0.6   # calm: a breath between the lines
SEQUENCE = [
    {"id": "open", "pause": 0.9},
    {"id": "r1", "voice": "voice/r1.mp3", "gap": GAP},
    {"id": "r2", "voice": "voice/r2.mp3", "gap": GAP},
    {"id": "r3", "voice": "voice/r3.mp3", "gap": GAP},
    {"id": "r4", "voice": "voice/r4.mp3", "gap": GAP},
    {"id": "r5", "voice": "voice/r5.mp3", "gap": GAP},
    {"id": "r6", "voice": "voice/r6.mp3", "gap": GAP},
    {"id": "r7", "voice": "voice/r7.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731  (seconds from the start of a clip)

# ---- events (clip-relative times were read from the detected pauses of each line) --------
E = dict(
    # r1  "Take any river. | Measure how far it really flows, | from its spring to its mouth."
    river_a0=at("r1", 1.2), river_a1=at("r1", 4.3),
    # r2  "Then measure the straight line between those two points. | Divide the first number by the second. | That ratio is called sinuosity."
    straight=at("r2", 0.5), formula_l=at("r2", 2.7), formula_d=at("r2", 3.3), formula_res=at("r2", 4.7), sinu_word=at("r2", 6.0),
    # r3  "A straight canal scores exactly one. | A path made of half circles scores pi over two, | about one point five seven."
    canal=at("r3", 0.1), canal_val=at("r3", 1.9), semi=at("r3", 2.6), semi_pi=at("r3", 4.5), semi_val=at("r3", 5.4),
    # r4  "Now let the bends grow. | When the river swings about 105 degrees away from straight, | the ratio reaches pi."
    omega_a=at("r4", 1.7), omega_b=at("r4", 4.85), pi_reach=at("r4", 6.0),
    # r5  "Why does it stop near there? | Because as a loop tightens, | its neck pinches off. | The river cuts a shortcut and leaves an oxbow lake."
    grow_a=at("r5", 1.5), grow_b=at("r5", 3.4), neck=at("r5", 3.2), cut=at("r5", 4.3), lake_label=at("r5", 5.6),
    # r6  "So winding rivers often end up with a ratio near three. | Not an exact law, | just a balance between order and chaos."
    axis=at("r6", 0.5), band=at("r6", 2.6), notlaw=at("r6", 3.7), balance=at("r6", 5.0),
    # r7  "Pi hides wherever circles hide. | Even in a river. | Follow for more math, slowly."
    roll_a=at("r7", 0.15), roll_b=at("r7", 1.7), pi_big=at("r7", 1.8), follow=at("r7", 3.3),
)
A.write_timeline(HERE, cues, total, E)

# ---- sound: accents only, never on top of a word -------------------------------------------
mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                  # title
sfx(A.sfx_pop(), E["river_a0"], 0.5)
sfx(A.sfx_pop(900, 300), E["straight"], 0.5)
sfx(A.sfx_tick(2200), E["formula_res"], 0.8)
sfx(A.sfx_ding(1318.5, 0.9), E["sinu_word"] + 0.9, 0.7)      # chime right after the word, not on it
sfx(A.sfx_pop(), E["canal_val"], 0.5)
sfx(A.sfx_ding(1046.5, 0.9), E["semi_val"], 0.7)
sfx(A.sfx_ding(1568, 1.4), E["pi_reach"] + 0.65, 1.0)
sfx(A.sfx_sparkle(1568, 5, 0.06), E["pi_reach"] + 0.75, 0.6)
sfx(A.sfx_pop(500, 200), E["neck"], 0.6)
sfx(A.sfx_pop(1000, 300), E["cut"], 0.8)
sfx(A.sfx_ding(659.3, 1.2), E["lake_label"], 0.6)
sfx(A.sfx_pop(), E["band"], 0.5)
sfx(A.sfx_ding(1318.5, 1.0), E["pi_big"], 0.8)
sfx(A.sfx_pop(), E["follow"], 0.5)

music = A.music_math(total + 0.6, bpm=58)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
DUCK_SFX = 0.9
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, DUCK_SFX)
raw = mx.render(duck=0.5, duck_sfx=DUCK_SFX)

(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
