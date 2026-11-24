"""Episode 95 (Minecraft stickman): "Minecraft, but it's GTA" - own parody for @dannylumb6215 ("an animation where you play GTA 6").

He punches a villager for its bread, the wanted stars climb, the iron golems ("iron police") chase him, a golem flings him
into the air (iron golems really attack by throwing their target upwards) and he lands in a hay bale: escaped. But hurting a
villager makes villagers' prices go up (gossip), so his bread now costs 64 emeralds (64 = the price cap of one trade).
No logos or assets from any other game: own stars, own title, Minecraft textures + own pixel-art villager and golem.
Run:  python3 build_audio.py
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.2},
    {"id": "g0", "voice": "voice/g0.mp3", "gap": 0.2},
    {"id": "g1", "voice": "voice/g1.mp3"},
    {"id": "grab", "pause": 0.7},                      # punches, the bread drops, he grabs it
    {"id": "g2", "voice": "voice/g2.mp3", "gap": 0.1},
    {"id": "g3", "voice": "voice/g3.mp3"},
    {"id": "chase", "pause": 1.5},                     # chase, stars 3 + 4, the golem flings him
    {"id": "g4", "voice": "voice/g4.mp3", "gap": 0.35},
    {"id": "g5", "voice": "voice/g5.mp3"},
    {"id": "end", "pause": 0.9},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
E = dict(
    walk0=st["g1"] - 0.6, hits=[en["g1"] + 0.0, en["g1"] + 0.22, en["g1"] + 0.44], grab=en["g1"] + 0.6,
    star1=st["g2"] + 0.05, star2=P("g2", 0, 1) + 0.05, golem=P("g2", 1, 1) - 0.2,
    run=st["g3"], star3=st["chase"] + 0.1, star4=st["chase"] + 0.6, fling=st["chase"] + 1.0,
    star5=st["g4"] + 0.05, land=st["g4"] + 1.1, escaped=P("g4", 1, 1) + 0.15, glare=P("g4", 2, 1),
    trade=st["g5"] - 0.1, price=st["g5"] + 1.2, follow=P("g5", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL * (1.0 if free(t) else 0.3))


for i, h in enumerate(E["hits"]):
    sfx(A.sfx_hit(1.0 + 0.1 * i), h, 0.5)
sfx(A.sfx_pop(700, 300), E["grab"], 0.4)
for k in ("star1", "star2", "star3", "star4", "star5"):
    sfx(A.sfx_ding(1318.5, 0.4), E[k], 0.4)
sfx(A.sfx_thud(0.4, 90, 40), E["golem"], 0.5)
for i in range(6):
    sfx(A.sfx_thud(0.25, 100, 45), E["golem"] + 0.4 + 0.35 * i, 0.25)
sfx(A.sfx_hit(0.7), E["fling"], 0.6); sfx(A.sfx_whoosh(0.8, 300, 3000), E["fling"] + 0.05, 0.4)
sfx(A.sfx_thud(0.3, 140, 60), E["land"], 0.5)
sfx(A.sfx_xp(), E["escaped"], 0.3)
sfx(A.sfx_fail_horn(), E["price"], 0.3)
sfx(A.sfx_pop(), E["follow"], 0.35)

music = A.music_minecraft(total + 0.6, bpm=118, seed=95)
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
