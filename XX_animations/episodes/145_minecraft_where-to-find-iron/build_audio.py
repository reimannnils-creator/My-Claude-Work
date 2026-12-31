"""Episode 145 (Minecraft stickman, series YOU DECIDE): "Where to find iron in Minecraft (Y 232 and Y 16)" - ends with a COMMENT VOTE for the next ore (copper or emerald). Voice: spark.

Facts (1.18+, Java): iron ore generates from Y -64 up to Y 320; most common at Y 232 (mountains) and Y 16 (underground); needs a stone pickaxe or better.
Run:  ./make.sh 145_minecraft_where-to-find-iron   (from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "i1": "Where do you find iron? In two places.",
    "i2": "On mountains, the best level is y two hundred thirty-two.",
    "i3": "Underground, it is y sixteen. Bring a stone pickaxe.",
    "i4": "Which ore is next? Comment copper or emerald. The winner comes next!",
}
SEQUENCE = [{"id": "open", "pause": 0.4}]
for k, g in zip(TXT, [0.0, 0.3, 0.0, 0.3]):
    SEQUENCE.append({"id": k, "voice": f"voice/{k}.mp3", "gap": g} if g else {"id": k, "voice": f"voice/{k}.mp3"})
SEQUENCE += [{"id": "end", "pause": 2.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


E = dict(hk=st["i1"] + 1.5, dig0=st["i1"] + 0.9, a232=wp("i2", "y two hundred"), dive0=en["i2"] - 0.25, a16=wp("i3", "y sixteen"), pick=wp("i3", "Bring a"),
         strip0=en["i3"] + 0.05, vote=st["i4"] + 0.05, hA=wp("i4", "copper"), hB=wp("i4", "emerald"), foot=wp("i4", "The winner"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.6 * (1.0 if free(t) else 0.3))


n = int((E["a232"] - E["dig0"]) * 9)                                     # digging down from the mountain top
for i in range(n):
    sfx(A.sfx_hit(0.8 + 0.2 * (i % 3)), E["dig0"] + 0.1 + i * (E["a232"] - E["dig0"]) / n, 0.1)
sfx(A.sfx_ding(1568, 0.9), E["a232"] + 0.1, 0.25); sfx(A.sfx_sparkle(1568.0, 8, 0.05), E["a232"] + 0.1, 0.2)
sfx(A.sfx_whoosh(E["a16"] - E["dive0"], 300, 3200, rising=False), E["dive0"], 0.22)
sfx(A.sfx_ding(1568, 0.9), E["a16"] + 0.1, 0.25); sfx(A.sfx_sparkle(1568.0, 8, 0.05), E["a16"] + 0.1, 0.2)
sfx(A.sfx_pop(500, 150), E["pick"], 0.2)
for k, ox in enumerate([3, 5, 7]):                                        # ore blocks break as the tunnel reaches them (matches oreT in scene.js)
    tk = E["strip0"] + 0.1 + ox / 10 * 3
    sfx(A.sfx_break(), tk, 0.2); sfx(A.sfx_xp(), tk + 0.15, 0.15)
sfx(A.sfx_pop(500, 900), E["vote"], 0.35); sfx(A.sfx_pop(900, 300), E["hA"], 0.3); sfx(A.sfx_pop(900, 300), E["hB"], 0.3)
music = A.music_minecraft(total + 0.6, bpm=100, seed=145)
music *= 0.022 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, 0.8)
raw = mx.render(duck=0.55, duck_sfx=0.8)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
