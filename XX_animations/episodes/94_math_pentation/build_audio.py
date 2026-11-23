"""Episode 94 (Math Bites #39): "You asked: 9 pentated to 9" - sequel to episode 49 (tetration), comments under episode 34.

9↑↑↑2 = 9↑↑9 (a tower of nine 9s); 9↑↑↑3 = 9↑↑(9↑↑9) (a tower of 9s whose height is 9↑↑9);
9↑↑↑9 = 9↑↑(9↑↑(...(9↑↑9)...)) with nine 9s. Four arrows (hexation): Graham's g1 = 3↑↑↑↑3, Graham's number = g64.
Run:  python3 build_audio.py
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

nest = "9"
for _ in range(8):
    nest = f"9↑↑({nest})"
assert nest.count("9") == 9 and nest.count("↑↑") == 8

SEQUENCE = [
    {"id": "open", "pause": 0.2},
    {"id": "p0", "voice": "voice/p0.mp3", "gap": 0.35},
    {"id": "p1", "voice": "voice/p1.mp3", "gap": 0.4},
    {"id": "p2", "voice": "voice/p2.mp3", "gap": 0.4},
    {"id": "p3", "voice": "voice/p3.mp3", "gap": 0.4},
    {"id": "p4", "voice": "voice/p4.mp3", "gap": 0.4},
    {"id": "p5", "voice": "voice/p5.mp3", "gap": 1.1},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
E = dict(
    tow0=at("p1", 0.1), tow1=P("p1", 0, 1) + 0.1, tow2=P("p1", 0, 1) + 2.2,
    pen=at("p2", 0.1), p3=P("p2", 0, 1) + 0.1, height=P("p2", 1, 1) + 0.1,
    nest0=at("p3", 0.2), nest1=P("p3", 0, 0), never=P("p3", 0, 1) + 0.1,
    four=at("p4", 0.1), graham=P("p4", 0, 1) + 0.1,
    ask=at("p5", 0.1), follow=P("p5", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.5)
for i in range(9):                                                   # the tower of nine nines
    sfx(A.sfx_tick(1200 + 90 * i), E["tow1"] + i * 0.2, 0.35)
sfx(A.sfx_whoosh(0.6, 300, 2600), E["pen"], 0.35)
sfx(A.sfx_pop(), E["p3"], 0.45); sfx(A.sfx_ding(1046.5, 0.9), E["height"], 0.4)
for i in range(8):                                                   # nesting again and again
    sfx(A.sfx_pop(500 + 60 * i, 250 + 30 * i), E["nest0"] + i * (E["nest1"] - E["nest0"]) / 8, 0.35)
sfx(A.sfx_boom(1.4), E["never"], 0.2)
sfx(A.sfx_sparkle(), E["graham"], 0.45)
sfx(A.sfx_pop(), E["follow"], 0.45)

music = A.music_math(total + 0.6, bpm=64, seed=94)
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
