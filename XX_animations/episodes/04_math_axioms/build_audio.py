"""Episode 04 (Math, calm): "Axioms" - timeline + events + sound mix.

Run:  python3 build_audio.py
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
    {"id": "a1", "voice": "voice/a1.mp3", "gap": GAP},
    {"id": "a2", "voice": "voice/a2.mp3", "gap": GAP},
    {"id": "a3", "voice": "voice/a3.mp3", "gap": GAP},
    {"id": "a4", "voice": "voice/a4.mp3", "gap": GAP},
    {"id": "a5", "voice": "voice/a5.mp3", "gap": GAP},
    {"id": "a6", "voice": "voice/a6.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731

E = dict(
    # a1  "Every proof stands on something. | Mathematicians call these starting rules axioms: | statements we accept without proving them."
    pyr_base=at("a1", 0.3), pyr_up=at("a1", 1.0), axiom_word=at("a1", 4.2), accepted=at("a1", 5.4),
    # a2  "Example one, from Euclid, over two thousand years ago: | through any two points, | there is exactly one straight line."
    e_title=at("a2", 0.1), e_A=at("a2", 3.7), e_B=at("a2", 4.4), e_line=at("a2", 5.2), e_label=at("a2", 5.9),
    # a3  "Example two, | the Peano axioms. | Zero is a number. | Every number has a next number. | From just that, you can build one, two, three, | and all of arithmetic."
    p_title=at("a3", 0.1), p_zero=at("a3", 2.7), p_next=at("a3", 4.0), p_one=at("a3", 4.6),
    p_two=at("a3", 7.0), p_three=at("a3", 7.55), p_dots=at("a3", 8.1), p_sum=at("a3", 8.8),
    # a4  "Example three: | through a point beside a line, | there is exactly one parallel line. | That single rule makes the angles of every triangle add up to 180 degrees."
    q_title=at("a4", 0.1), q_line=at("a4", 1.3), q_point=at("a4", 2.0), q_par=at("a4", 3.1), q_label=at("a4", 4.3),
    q_tri=at("a4", 5.5), q_ang=at("a4", 7.0), q_sum=at("a4", 8.6),
    # a5  "Drop that rule, and you get a new world. | On a sphere there are no parallels, | and a triangle can have three right angles: | two hundred seventy degrees."
    s_rule=at("a5", 0.2), s_strike=at("a5", 0.9), s_new=at("a5", 1.5), s_world=at("a5", 2.7), s_tri=at("a5", 4.6), s_marks=at("a5", 5.4), s_sum=at("a5", 7.1),
    # a6  "Axioms are not facts about the universe. | They are choices. | Choose differently, | and mathematics changes with you. | Follow for more calm math."
    c_facts=at("a6", 0.3), c_choice=at("a6", 2.55), c_fork=at("a6", 4.1), c_left=at("a6", 5.3), c_right=at("a6", 5.9), follow=at("a6", 7.5),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)
for i in range(6):                                              # the pyramid builds block by block
    sfx(A.sfx_pop(600 + 70 * i, 220), E["pyr_base"] + i * 0.33, 0.5)
sfx(A.sfx_ding(1046.5, 1.0), E["axiom_word"] + 0.9, 0.7)       # just after the word "axioms"
sfx(A.sfx_pop(), E["e_A"], 0.5)
sfx(A.sfx_pop(), E["e_B"], 0.5)
sfx(A.sfx_ding(1318.5, 0.9), E["e_label"] + 0.8, 0.6)
sfx(A.sfx_pop(900, 300), E["p_zero"], 0.5)
for k, key in enumerate(["p_one", "p_two", "p_three"]):
    sfx(A.sfx_pop(700 + 120 * k, 250), E[key], 0.5)
sfx(A.sfx_ding(1318.5, 1.0), E["p_sum"], 0.5)
sfx(A.sfx_pop(), E["q_point"], 0.5)
sfx(A.sfx_pop(900, 300), E["q_par"], 0.5)
sfx(A.sfx_pop(), E["q_tri"], 0.5)
sfx(A.sfx_tick(2200), E["q_ang"], 0.7)
sfx(A.sfx_ding(1568, 1.2), E["q_sum"] + 0.9, 0.6)
sfx(A.sfx_pop(500, 200), E["s_strike"], 0.6)
sfx(A.sfx_ding(784, 1.2), E["s_world"], 0.5)
sfx(A.sfx_pop(), E["s_tri"], 0.5)
sfx(A.sfx_ding(1568, 1.4), E["s_sum"] + 1.5, 0.8)
sfx(A.sfx_ding(1046.5, 1.0), E["c_choice"] + 0.95, 0.6)
sfx(A.sfx_pop(), E["c_fork"], 0.5)
sfx(A.sfx_pop(), E["follow"], 0.5)

music = A.music_math(total + 0.6, bpm=58, seed=9)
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
