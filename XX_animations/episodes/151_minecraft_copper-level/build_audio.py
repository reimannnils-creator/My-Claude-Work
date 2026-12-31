"""Episode 151 (Minecraft stickman, series YOU DECIDE - VOTE payoff): "Copper: the best level is Y 48" - the winning option of the comment vote on episode 145 (copper vs emerald).
HELD BACK: publish only when COPPER won the vote (count at the next daily run, see INTERAKTIV.md); otherwise episode 157 (emerald) goes out. Voice: spark.

Facts (1.18+, Java): copper ore generates from Y -16 to Y 112, most common at Y 48; a stone pickaxe is enough; copper blocks oxidize (exposed -> weathered -> oxidized, green) over time.
Run:  ./make.sh 151_minecraft_copper-level   (from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "q1": "Here is the other option: copper! The best level is y forty-eight.",
    "q2": "A stone pickaxe is enough. And copper turns green over time!",
    "q3": "You decide what comes next. Follow, and keep voting!",
}
SEQUENCE = [{"id": "open", "pause": 0.4}, {"id": "q1", "voice": "voice/q1.mp3"}, {"id": "q2", "voice": "voice/q2.mp3", "gap": 0.3},
            {"id": "q3", "voice": "voice/q3.mp3", "gap": 0.3}, {"id": "end", "pause": 2.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


E = dict(pay0=0.1, pay1=wp("q1", "The best level") - 0.05, dig0=wp("q1", "The best level"), a48=wp("q1", "forty-eight") + 0.1,
         pick=st["q2"] + 0.05, strip0=st["q2"] + 0.1, ox0=wp("q2", "And copper"), green=wp("q2", "turns green"), card=st["q3"] - 0.05)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.6 * (1.0 if free(t) else 0.3))


sfx(A.sfx_pop(500, 900), E["pay0"] + 0.05, 0.3)
n = int((E["a48"] - E["dig0"]) * 9)                                       # digging down from the mountain top
for i in range(n):
    sfx(A.sfx_hit(0.8 + 0.2 * (i % 3)), E["dig0"] + 0.1 + i * (E["a48"] - E["dig0"]) / n, 0.1)
sfx(A.sfx_whoosh(E["a48"] - E["dig0"], 300, 3200, rising=False), E["dig0"], 0.2)
sfx(A.sfx_ding(1568, 0.9), E["a48"] + 0.1, 0.25); sfx(A.sfx_sparkle(1568.0, 8, 0.05), E["a48"] + 0.1, 0.2)
sfx(A.sfx_pop(500, 150), E["pick"], 0.2)
for ox in [3, 5, 7]:                                                       # ore blocks break as the tunnel reaches them (matches oreT in scene.js)
    tk = E["strip0"] + 0.1 + ox / 10 * 3
    sfx(A.sfx_break(), tk, 0.2); sfx(A.sfx_xp(), tk + 0.15, 0.15)
for i in range(4):                                                         # the four oxidation stages pop in (matches oxidation() in scene.js)
    sfx(A.sfx_pop(400 + 120 * i, 800 + 120 * i), E["ox0"] + 0.15 + i * 0.42, 0.25)
sfx(A.sfx_sparkle(1568.0, 10, 0.05), E["green"] + 0.5, 0.2)
sfx(A.sfx_pop(500, 900), E["card"] + 0.05, 0.3); sfx(A.sfx_ding(1318, 0.9), E["card"] + 0.2, 0.2)
music = A.music_minecraft(total + 0.6, bpm=100, seed=151)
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
