"""Episode 27 (Math Bites #15): "1 + 1/2 + 1/4 + ... = 2" - timeline + events + sound mix.

Run:  python3 build_audio.py     (or ./make.sh 27_math_halving-series from XX_animations/)
Voice lines (audio/voice/s1..s6.mp3, texts in voice_lines.json) are generated once and not touched here.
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
    {"id": "s1", "voice": "voice/s1.mp3", "gap": GAP},
    {"id": "s2", "voice": "voice/s2.mp3", "gap": GAP},
    {"id": "s3", "voice": "voice/s3.mp3", "gap": GAP},
    {"id": "s4", "voice": "voice/s4.mp3", "gap": GAP},
    {"id": "s5", "voice": "voice/s5.mp3", "gap": GAP},
    {"id": "s6", "voice": "voice/s6.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # s1  "What is one half, | plus one quarter, | plus one eighth, going on forever?"
    f1=S0("s1") + 1.0, f2=P("s1", 0, 1), f3=P("s1", 1, 1), q=S1("s1") - 0.35,
    # s2  "Take a square. | Fill half of it. | Then half of what is left. | Then half again."
    sq=S0("s2") + 0.04, pc1=P("s2", 0, 1) + 0.1, pc2=P("s2", 1, 1) + 0.1, pc3=P("s2", 2, 1),
    # s3  "The pieces never overlap, and they never leave the square."   (pieces 4..10)
    more0=S0("s3") + 0.1, more_dt=0.28,
    # s4  "So the whole sum is exactly one."
    one=S1("s4") - 0.55,
    # s5  "Start with an extra one, | and one plus one half plus one quarter, | and so on, | is exactly two."
    extra=S0("s5") + 0.1, terms=P("s5", 0, 1) + 0.05, two=P("s5", 2, 1),
    # s6  "Infinitely many steps. | A finite answer. | Follow for more."
    bars0=S0("s6") + 0.05, bar_dt=0.11, finite=P("s6", 0, 1), follow=P("s6", 1, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
for t in (E["f1"], E["f2"], E["f3"]):
    sfx(A.sfx_pop(700, 280), t, 0.3)
sfx(A.sfx_ding(1175, 0.8), E["q"] + 0.1, 0.35)
sfx(A.sfx_pop(500, 200), E["sq"], 0.3)
for i, t in enumerate((E["pc1"], E["pc2"], E["pc3"])):                              # half, quarter, eighth
    sfx(A.sfx_pop(900 - 80 * i, 300), t, 0.35)
for i in range(7):                                                                  # the smaller and smaller pieces
    sfx(A.sfx_tick(1300 + 120 * i), E["more0"] + i * E["more_dt"], 0.25)
sfx(A.sfx_ding(1318.5, 1.2), E["one"] + 0.1, 0.5)                                   # = 1
sfx(A.sfx_pop(500, 900), E["extra"], 0.3)
sfx(A.sfx_pop(900, 300), E["terms"], 0.3)
sfx(A.sfx_ding(1568, 1.2), E["two"] + 0.1, 0.5)                                     # = 2
for i in range(10):                                                                 # bars creep towards 2
    sfx(A.sfx_tick(1000 + 90 * i), E["bars0"] + i * E["bar_dt"], 0.2)
sfx(A.sfx_ding(1318.5, 1.0), E["finite"] + 0.1, 0.4)
sfx(A.sfx_pop(), E["follow"], 0.45)

music = A.music_math(total + 0.6, bpm=58, seed=27)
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
