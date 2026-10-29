"""Episode 16 (Math Bites #9): "The birthday paradox" - timeline + events + sound mix.

Run:  python3 build_audio.py     (or ./make.sh 16_math_birthday-paradox from XX_animations/)
Voice lines (audio/voice/b1..b5.mp3, texts in voice_lines.json) are generated once and not touched here.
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
    {"id": "b1", "voice": "voice/b1.mp3", "gap": GAP},
    {"id": "b2", "voice": "voice/b2.mp3", "gap": GAP},
    {"id": "b3", "voice": "voice/b3.mp3", "gap": GAP},
    {"id": "b4", "voice": "voice/b4.mp3", "gap": GAP},
    {"id": "b5", "voice": "voice/b5.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)

E = dict(
    # b1  "How many people must be in a room, before two of them probably share a birthday?"
    people0=0.55, people_dt=0.33, n_people=12,
    # b2  "Not 365. | Not even 183. | Only 23."
    n365=at("b2", 0.05), strike1=P("b2", 0, 0) - 0.15, n183=P("b2", 0, 1), strike2=P("b2", 1, 0) - 0.15, n23=P("b2", 1, 1),
    # b3  "It is not about people, | it is about pairs. | 23 people form 253 pairs, | and every pair is a chance."
    circle=at("b3", 0.1), pairs0=P("b3", 1, 1), pairs1=P("b3", 2, 0), match=P("b3", 2, 1),
    # b4  "With 23 people, the chance is 50.7 percent. | With 50, 97 percent. | With 70, 99.9."
    curve0=at("b4", 0.1), m23=P("b4", 0, 0) - 0.3, m50=P("b4", 1, 0) - 0.3, m70=cues["b4"]["speech"][1] - 0.5,
    # b5  "Our intuition counts people. | Probability counts pairs. | Follow for more."
    bar_people=at("b5", 0.2), bar_pairs=P("b5", 0, 1), follow=P("b5", 1, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                       # hook
for i in range(E["n_people"]):                                            # people walk into the room (soft pops, they sit under the voice)
    sfx(A.sfx_pop(520 + 30 * i, 240), E["people0"] + i * E["people_dt"], 0.22)
sfx(A.sfx_thud(0.25, 150, 70), E["strike1"] + 0.1, 0.5)                    # 365? crossed out
sfx(A.sfx_thud(0.25, 150, 70), E["strike2"] + 0.1, 0.5)                    # 183? crossed out
sfx(A.sfx_ding(1318.5, 1.2), E["n23"] + 0.1, 0.6)                          # 23!
for i in range(12):                                                        # pairs connect (ticks while the chords grow)
    sfx(A.sfx_tick(1300 + 70 * i), E["pairs0"] + i * (E["pairs1"] - E["pairs0"]) / 12, 0.25)
sfx(A.sfx_sparkle(), E["match"] + 0.05, 0.5)                               # the matching pair lights up
for t, f in ((E["m23"], 1046.5), (E["m50"], 1318.5), (E["m70"], 1568.0)):  # chart markers
    sfx(A.sfx_ding(f, 0.9), t, 0.5)
sfx(A.sfx_pop(500, 200), E["bar_people"], 0.4)
sfx(A.sfx_pop(900, 300), E["bar_pairs"] + 0.05, 0.5)
sfx(A.sfx_pop(), E["follow"], 0.45)

music = A.music_math(total + 0.6, bpm=58, seed=16)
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
