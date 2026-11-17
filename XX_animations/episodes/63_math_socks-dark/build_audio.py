"""Episode 63 (funny Math short, photos): "Socks in the dark" - pigeonhole principle: with two colours, any three socks contain a matching pair. Voices: river + honey. Photos generated with Claude Hub, cut out with assets_custom/cutout.py.

Run:  python3 build_audio.py     (or ./make.sh 63_math_socks-dark from XX_animations/)
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

IDS = "c1,c2,c3,c4,c5,c6,c7".split(",")
SEQUENCE = [{"id": "open", "pause": 0.05}]
SEQUENCE += [{"id": i, "voice": f"voice/{i}.mp3", "gap": 0.3} for i in IDS[:-1]]
SEQUENCE += [{"id": IDS[-1], "voice": f"voice/{IDS[-1]}.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

assert [len(cues[c]["pauses"]) for c in ("c1", "c4", "c5", "c7")] == [1, 1, 2, 2], "pause layout changed"
import itertools as _it
assert all(len({s for s in trio}) < 3 for trio in _it.product("RB", repeat=3)) and any(len(set(p)) == 2 for p in _it.product("RB", repeat=2) if len(set(p)) == 2)   # 3 socks: always a pair; 2 socks: not always
E = dict(
    ask=S0("c3"), guess=S0("c4"),                                           # c3 "How many socks must you grab ...?"  c4 honey "Uhh... all of them?"
    three=S0("c5"), g1=P("c5", 0, 1) + 0.05, g2=P("c5", 0, 1) + 0.65, g3=P("c5", 0, 1) + 1.25, match=P("c5", 1, 1),   # c5 "Just three! | Two colors, three socks, | so two of them must match."
    wow=S0("c6"), wash=S0("c7"), prompt=P("c7", 0, 1), sub=P("c7", 1, 1),   # c6 honey "Wow! So why can I never find my sock?"  c7 "Because the washing machine eats them. | How many socks did you lose? | Comment, and subscribe!"
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)

SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


for k in ("ask", "guess", "three", "wow", "wash", "prompt"):
    sfx(A.sfx_pop(650, 260), E[k], 0.22)
for k in ("g1", "g2", "g3"):
    sfx(A.sfx_whoosh(0.25, 500, 2600, True), E[k], 0.2); sfx(A.sfx_pop(500, 200), E[k] + 0.25, 0.2)
sfx(A.sfx_ding(1318.5, 1.0), E["match"] + 0.05, 0.3); sfx(A.sfx_ding(1568, 0.8), E["match"] + 0.25, 0.2)
sfx(A.sfx_thud(0.35, 120, 45), E["wash"] + 1.0, 0.3); sfx(A.sfx_thud(0.35, 100, 40), E["wash"] + 1.35, 0.25)
sfx(A.sfx_ding(784, 0.8), E["sub"] + 1.1, 0.25)
music = A.music_math(total + 0.6, bpm=70, seed=63)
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
