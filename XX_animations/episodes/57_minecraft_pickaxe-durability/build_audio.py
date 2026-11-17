"""Episode 57 (Minecraft stickman): "How many blocks can each pickaxe mine?" - durability board (Java: gold 32, wood 59, stone 131, iron 250, diamond 1561, netherite 2031; one use per block, no Unbreaking). Voices: sunny (narrator) + honey (stickman).

Run:  python3 build_audio.py     (or ./make.sh 57_minecraft_pickaxe-durability from XX_animations/)
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

IDS = "d1,d2,d3,d4,d5,d6".split(",")
SEQUENCE = [{"id": "open", "pause": 0.4}]
SEQUENCE += [{"id": i, "voice": f"voice/{i}.mp3", "gap": 0.4} for i in IDS[:-1]]
SEQUENCE += [{"id": IDS[-1], "voice": f"voice/{IDS[-1]}.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

assert [len(cues[c]["pauses"]) for c in ("d2", "d3", "d4", "d6")] == [1, 2, 3, 1], "pause layout changed"
DUR = [32, 59, 131, 250, 1561, 2031]
E = dict(
    title=S0("d1"), dur=DUR,
    row=[S0("d2"), P("d2", 0, 1), S0("d3"), P("d3", 1, 1), S0("d4"), P("d4", 1, 1)],                  # gold, wood, stone, iron, diamond, netherite
    num=[S0("d2") + 1.05, P("d2", 0, 1) + 0.55, P("d3", 0, 1), P("d3", 1, 1) + 0.5, P("d4", 0, 1), P("d4", 2, 1)],
    lot=S0("d5"), follow=P("d6", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)

SFX_LEVEL = 0.5


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_pop(), E["title"] + 0.4, 0.2)
for r in E["row"]:
    sfx(A.sfx_pop(650, 260), r, 0.1)
for n in E["num"]:
    sfx(A.sfx_tick(1300), n, 0.25)
sfx(A.sfx_ding(1046.5, 0.8), E["lot"] + 0.9, 0.25)
sfx(A.sfx_pop(), E["follow"], 0.3)
music = A.music_minecraft(total + 0.6, bpm=100, seed=57)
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
