"""Episode 58 (Minecraft stickman): "How many items can each fuel smelt?" - Java burn times: planks 300 ticks = 1.5 items, coal 1600 = 8, blaze rod 2400 = 12, dried kelp block 4001 = 20, lava bucket 20000 = 100 (one item = 200 ticks = 10 s). Voices: sunny (narrator) + honey (stickman).

Run:  python3 build_audio.py     (or ./make.sh 58_minecraft_furnace-fuel from XX_animations/)
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

IDS = "u1,u2,u3,u4,u5,u6".split(",")
SEQUENCE = [{"id": "open", "pause": 0.4}]
SEQUENCE += [{"id": i, "voice": f"voice/{i}.mp3", "gap": 0.4} for i in IDS[:-1]]
SEQUENCE += [{"id": IDS[-1], "voice": f"voice/{IDS[-1]}.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

assert [len(cues[c]["pauses"]) for c in ("u2", "u3", "u4", "u6")] == [2, 1, 1, 1], "pause layout changed"
TICKS = [300, 1600, 2400, 4001, 20000]
ITEMS = [t / 200 for t in TICKS]                                       # 1.5, 8, 12, 20.005, 100
assert [round(i, 1) for i in ITEMS] == [1.5, 8.0, 12.0, 20.0, 100.0], ITEMS
E = dict(
    title=S0("u1"), items=[1.5, 8, 12, 20, 100],
    row=[S0("u2"), P("u2", 1, 1), S0("u3"), S0("u3") + 1.3, S0("u4") + 0.2],
    num=[P("u2", 0, 1), P("u2", 1, 1) + 0.3, S0("u3") + 0.9, P("u3", 0, 1), P("u4", 0, 1)],
    lava=S0("u5"), ten=S0("u6"), follow=P("u6", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)

SFX_LEVEL = 0.5


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_pop(), E["title"] + 0.4, 0.2)
for r in E["row"]:
    sfx(A.sfx_whoosh(0.3, 500, 2000, True), r, 0.15); sfx(A.sfx_pop(650, 260), r + 0.5, 0.2)
for n in E["num"]:
    sfx(A.sfx_tick(1300), n, 0.25)
sfx(A.sfx_ding(1046.5, 0.8), E["lava"] + 0.6, 0.25)
sfx(A.sfx_pop(), E["follow"], 0.3)
music = A.music_minecraft(total + 0.6, bpm=100, seed=58)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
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
