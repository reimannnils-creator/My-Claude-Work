"""Episode 56 (Math Bites #29): "Math! 4 cuts, 11 pizza pieces" (lazy caterer sequence) - timeline + events + sound mix. Voice: river (ElevenLabs, speed 0.97).

Run:  python3 build_audio.py     (or ./make.sh 56_math_pizza-cuts from XX_animations/)
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

IDS = "p1,p2,p3,p4,p5".split(",")
SEQUENCE = [{"id": "open", "pause": 0.4}]
SEQUENCE += [{"id": i, "voice": f"voice/{i}.mp3", "gap": 0.5} for i in IDS[:-1]]
SEQUENCE += [{"id": IDS[-1], "voice": f"voice/{IDS[-1]}.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

assert [len(cues[c]["pauses"]) for c in ("p2", "p3", "p4", "p5")] == [1, 1, 3, 1], "pause layout changed"
E = dict(
    q=S0("p1") + 0.1,
    n0=S0("p2"), cut1=S0("p2") + 1.1, cut2=P("p2", 0, 1) + 0.2,              # "No cuts: one piece. One cut: two. | Two cuts: four."
    cut3=S0("p3") + 0.25, cut4=P("p3", 0, 1) + 0.15,                         # "Three cuts: seven. | Four cuts: eleven."
    why=S0("p4"), cross=P("p4", 0, 1), adds=P("p4", 2, 1),                   # "Why? | Each new cut crosses all the old ones. | The fourth cut crosses three lines, | so it adds four pieces."
    formula=S0("p5"), follow=P("p5", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)

SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
for k in ("q", "why", "cross", "adds", "formula"):
    sfx(A.sfx_pop(650, 260), E[k], 0.25)
for k in ("cut1", "cut2", "cut3", "cut4"):
    sfx(A.sfx_whoosh(0.25, 600, 3000, True), E[k], 0.25)
    sfx(A.sfx_tick(1200), E[k] + 0.3, 0.25)
sfx(A.sfx_ding(1318.5, 1.0), E["cut4"] + 0.8, 0.3)
music = A.music_math(total + 0.6, bpm=62, seed=56)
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
