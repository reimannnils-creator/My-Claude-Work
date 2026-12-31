"""Episode 41 (Minecraft stickman): "Never walk on powder snow without leather boots" - timeline + events + sound mix. Voice: cedar.

Run:  python3 build_audio.py     (or ./make.sh 41_minecraft_powder-snow from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [{"id": "open", "pause": 0.5}]
for i in range(1, 5):
    SEQUENCE.append({"id": f"p{i}", "voice": f"voice/p{i}.mp3", "gap": 0.4})
SEQUENCE += [{"id": "p5", "voice": "voice/p5.mp3"}, {"id": "end", "pause": 1.0}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # p1 "This looks like normal snow."   (he walks along the snow field towards a patch)
    walk0=0.45,
    # p2 "It's | powder snow. | You sink. | You freeze. | And you can't climb out."
    label=P("p2", 0, 1), sink=P("p2", 1, 1), freeze=P("p2", 2, 1), climb=P("p2", 3, 1), reset=S1("p2") + 0.35,
    # p3 "The fix? | Leather boots."   (boots item)
    boots=P("p3", 0, 1),
    # p4 "With them, | you walk right on top."   (new run, boots on, he walks across the patch)
    walk1=P("p4", 0, 1) - 0.2,
    # p5 "Always carry | leather boots. | Follow for more."
    follow=P("p5", 1, 1) - 0.05,
)
E["flash"] = S1("p3") + 0.25
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


for k in range(4):
    sfx(A.sfx_tick(1500), E["walk0"] + 0.3 + k * 0.38, 0.12)                       # steps in the snow
sfx(A.sfx_pop(500, 150), E["label"], 0.2)
sfx(A.sfx_whoosh(0.6, 200, 1500, False), E["sink"] - 0.1, 0.25); sfx(A.sfx_thud(0.25, 120, 60), E["sink"] + 0.3, 0.3)
for k in range(10):                                                                # shivering
    sfx(A.sfx_tick(2400 + (k % 2) * 300), E["freeze"] + 0.08 * k, 0.1)
for k in range(3):
    sfx(A.sfx_pop(300, 200), E["climb"] + 0.5 * k, 0.15)
sfx(A.sfx_ding(1318.5, 1.0), E["boots"] + 0.05, 0.3); sfx(A.sfx_sparkle(1568.0, 6, 0.05), E["boots"] + 0.1, 0.2)
for k in range(6):
    sfx(A.sfx_tick(1500), E["walk1"] + 0.1 + k * 0.38, 0.12)
sfx(A.sfx_pop(), E["follow"], 0.3)

music = A.music_minecraft(total + 0.6, bpm=96, seed=41)
music *= 0.022 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
DUCK_SFX = 0.8
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, DUCK_SFX)
raw = mx.render(duck=0.55, duck_sfx=DUCK_SFX)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
