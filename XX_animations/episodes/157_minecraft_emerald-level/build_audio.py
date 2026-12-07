"""Episode 157 (Minecraft stickman, series YOU DECIDE - VOTE payoff): "Emerald: only in mountains, the higher the more" - the other option of the comment vote on episode 145 (copper vs emerald).
HELD BACK: publish only when EMERALD won the vote (count at the next daily run, see INTERAKTIV.md); otherwise it follows episode 151 one or two days later. Voice: spark.

Facts (1.18+, Java): emerald ore only generates in mountain biomes (windswept hills, meadow, grove, peaks ...), from Y -16 up to Y 320, more of it the higher you go; needs an iron pickaxe or better.
Run:  ./make.sh 157_minecraft_emerald-level   (from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "q1": "You voted for emerald! It only generates in mountains.",
    "q2": "The higher you climb, the more you find. Bring an iron pickaxe!",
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


E = dict(pay0=0.1, pay1=wp("q1", "It only") - 0.05, mount=wp("q1", "mountains"), climb0=wp("q1", "mountains") - 0.3, freq0=st["q2"] + 0.05, climb1=wp("q2", "Bring an") + 0.3,
         pick=wp("q2", "Bring an"), card=st["q3"] - 0.05)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.6 * (1.0 if free(t) else 0.3))


sfx(A.sfx_pop(500, 900), E["pay0"] + 0.05, 0.3)
sfx(A.sfx_pop(500, 900), E["mount"], 0.2)
n = int((E["climb1"] - E["climb0"]) * 5)                                   # climbing: ladder steps
for i in range(n):
    sfx(A.sfx_tick(), E["climb0"] + i * (E["climb1"] - E["climb0"]) / n, 0.15)
sfx(A.sfx_whoosh(E["climb1"] - E["climb0"], 250, 2400, rising=True), E["climb0"], 0.18)
for oy in [150, 215, 285]:                                                 # emerald ore breaks when he passes it (matches oreT in scene.js)
    tk = E["climb0"] + (oy - 0.5 - 90) / (300 - 90) * (E["climb1"] - E["climb0"])
    sfx(A.sfx_break(), tk, 0.2); sfx(A.sfx_xp(), tk + 0.12, 0.18)
sfx(A.sfx_pop(500, 150), E["pick"], 0.2)
sfx(A.sfx_ding(1568, 0.9), E["climb1"] + 0.05, 0.22); sfx(A.sfx_sparkle(1568.0, 8, 0.05), E["climb1"] + 0.05, 0.2)
sfx(A.sfx_pop(500, 900), E["card"] + 0.05, 0.3); sfx(A.sfx_ding(1318, 0.9), E["card"] + 0.2, 0.2)
music = A.music_minecraft(total + 0.6, bpm=100, seed=157)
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
