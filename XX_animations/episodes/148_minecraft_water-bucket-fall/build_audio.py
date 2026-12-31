"""Episode 148 (Minecraft stickman, series YOU DECIDE, LIKE = LIFE): "POV: you fall from the sky with one water bucket" (setup).

He falls 256 blocks, time freezes 4.5 blocks above the ground, the LIKE card says: goal reached = he lands in the water (ep 154), not reached = splat (ep 155).
The true ending is published after the real like count is known (INTERAKTIV.md). Voices: narrator spark, stickman honey.
Run:  ./make.sh 148_minecraft_water-bucket-fall   (from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

GOAL = 25
TXT = {"w4": "Will he make it? The likes decide. Reach the goal, and he lands in the water. If not... splat."}
SEQUENCE = [
    {"id": "open", "pause": 0.25},
    {"id": "w0", "voice": "voice/w0.mp3"},
    {"id": "w1", "voice": "voice/w1.mp3", "gap": 0.3},
    {"id": "w2", "voice": "voice/w2.mp3", "gap": 0.3},
    {"id": "w3", "voice": "voice/w3.mp3", "gap": 0.4},
    {"id": "w4", "voice": "voice/w4.mp3", "gap": 0.35},
    {"id": "end", "pause": 2.2},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


E = dict(mode="setup", goal=GOAL, hk=en["w0"] - 0.2, fallEnd=en["w3"] + 0.15, like=st["w4"] + 0.05,
         fill0=wp("w4", "The likes decide"), fill1=wp("w4", "Reach the goal"), winT=wp("w4", "Reach the goal"), loseT=wp("w4", "If not"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.6 * (1.0 if free(t) else 0.3))


sfx(A.sfx_whoosh(5.5, 200, 2600, rising=True), 0.1, 0.16)
sfx(A.sfx_whoosh(3.0, 400, 3000, rising=True), st["w2"] + 0.5, 0.12)
for k in range(5):                                                      # heartbeat while he waits
    sfx(A.sfx_thud(0.25, 90, 45), E["fallEnd"] - 1.0 + k * 0.55, 0.22)
sfx(A.sfx_tick(900), E["fallEnd"], 0.3)
sfx(A.sfx_pop(500, 900), E["like"], 0.35)
for i in range(10):                                                      # hearts fill one by one
    sfx(A.sfx_tick(1400 + 80 * i), E["fill0"] + i * (E["fill1"] - E["fill0"]) / 10 * 0.9, 0.18)
sfx(A.sfx_ding(1568, 0.6), E["winT"], 0.2); sfx(A.sfx_pop(300, 120), E["loseT"], 0.25)
music = A.music_minecraft(total + 0.6, bpm=118, seed=148)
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
