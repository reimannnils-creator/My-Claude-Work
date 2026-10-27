"""Episode 02 (Minecraft stickman): timeline + events + sound mix.

Run:  python3 build_audio.py
Writes timeline.json (read by scene.js) and audio/mix.wav (read by the renderer).
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.35},
    {"id": "n1", "voice": "voice/n1.mp3", "gap": 0.25},
    {"id": "s1", "voice": "voice/s1.mp3", "gap": 0.15},
    {"id": "dig", "pause": 3.3},
    {"id": "s2", "voice": "voice/s2.mp3", "gap": 0.1},
    {"id": "cheer", "pause": 2.0},
    {"id": "s3", "voice": "voice/s3.mp3", "over": "cheer", "offset": 0.05},
    {"id": "mine", "pause": 1.95},
    {"id": "nodrop", "pause": 0.8},
    {"id": "n2", "voice": "voice/n2.mp3", "gap": 0.2},
    {"id": "s4", "voice": "voice/s4.mp3", "gap": 0.1},
    {"id": "creeper", "pause": 2.5},
    {"id": "boom", "pause": 1.7},
    {"id": "n3", "voice": "voice/n3.mp3", "gap": 0.9},
]

cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
sp = {k: v["speech"][0] for k, v in cues.items() if "speech" in v}

# ---- events -------------------------------------------------------------------
dig = []
for k in range(3):
    t0 = st["dig"] + 0.15 + 1.05 * k
    dig.append([t0 + 0.18, t0 + 0.40, t0 + 0.62, t0 + 1.0])  # hit, hit, break, land
m0 = st["mine"]
E = dict(
    dig=dig,
    ore_reveal=sp["s2"] + 0.62, ore_flash=sp["s2"] + 1.2,   # glint on "is that", flash on "DIAMONDS"
    cheer=st["cheer"],
    mine=[m0 + 0.35, m0 + 0.8, m0 + 1.25], mine_land=m0 + 1.65,
    nodrop=st["nodrop"],
    tooltip=st["n2"], tooltip_end=st["s4"],
    cr_drop=st["creeper"] + 0.05, cr_land=st["creeper"] + 0.55, cr_hiss=st["creeper"] + 0.7,
    boom=st["boom"],
    score=st["n3"] + 0.35, follow=sp["n3"] + 1.75,   # button on "Follow for more!"
)
A.write_timeline(HERE, cues, total, E)

# ---- sound ---------------------------------------------------------------------
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g)


def trim(x, dur):
    n = int(dur * A.SR)
    y = x[:n].copy()
    y[-int(0.05 * A.SR):] *= np.linspace(1, 0, int(0.05 * A.SR))
    return y


sfx(A.sfx_thud(0.4, 160, 50), 0.25, 0.9)                     # title slam
sfx(A.sfx_whoosh(0.35, 300, 4000, True), 0.0, 0.5)
sfx(A.sfx_pop(), sp["s1"], 0.7)                               # speech bubble

for hit1, hit2, brk, land in E["dig"]:
    sfx(A.sfx_hit(1.0), hit1, 0.9)
    sfx(A.sfx_hit(0.9), hit2, 0.9)
    sfx(A.sfx_break(), brk, 0.9)
    sfx(A.sfx_fall(0.3), brk + 0.04, 0.6)
    sfx(A.sfx_thud(0.25, 110, 50), land, 0.55)

sfx(A.sfx_pop(), sp["s2"], 0.6)
sfx(A.sfx_sparkle(1318.5, 4, 0.07), E["ore_reveal"], 0.5)
sfx(A.sfx_ding(1568), E["ore_flash"], 0.9)
sfx(A.sfx_sparkle(1568, 8, 0.05), E["ore_flash"], 0.8)

rng = np.random.default_rng(11)
for i in range(9):                                            # xp-orb style cheer
    sfx(A.sfx_xp(), E["cheer"] + 0.1 + i * 0.22 + rng.uniform(0, 0.06), 0.5)
for i in range(3):
    sfx(A.sfx_thud(0.2, 100, 55), E["cheer"] + 0.45 + i * 0.7, 0.35)
sfx(A.sfx_pop(), sp["s3"], 0.6)

for i, h in enumerate(E["mine"]):
    last = i == 2
    sfx(A.sfx_hit(1.35 - 0.1 * i), h, 0.9)
    if last:
        sfx(A.sfx_break(), h, 0.9)
sfx(A.sfx_fall(0.3), E["mine"][2] + 0.04, 0.6)
sfx(A.sfx_thud(0.25, 110, 50), E["mine_land"], 0.55)
sfx(A.sfx_cricket(3), E["nodrop"] + 0.05, 0.9)
sfx(trim(A.sfx_fail_horn(), 1.15), E["nodrop"] + 0.1, 0.55)

sfx(A.sfx_pop(900, 350), E["tooltip"], 0.7)
sfx(A.sfx_pop(), sp["s4"], 0.6)

sfx(A.sfx_whoosh(0.5, 200, 2500, False), E["cr_drop"], 0.7)
sfx(A.sfx_thud(0.4, 140, 45), E["cr_land"], 0.95)
sfx(A.sfx_hiss(1.75), E["cr_hiss"], 0.8)
sfx(A.sfx_boom(2.2), E["boom"], 1.0)
for i in range(7):                                            # falling debris
    sfx(A.sfx_hit(0.8 + 0.1 * (i % 3)), E["boom"] + 0.55 + i * 0.11 + rng.uniform(0, 0.05), 0.35)

sfx(A.sfx_ding(1318.5), E["score"], 0.7)
for i in range(3):
    sfx(A.sfx_ding(1568 + 160 * i, 1.0), E["score"] + 0.25 + 0.2 * i, 0.5)
sfx(A.sfx_pop(), E["follow"], 0.8)
sfx(A.sfx_sparkle(1318.5, 6, 0.05), E["follow"], 0.5)

music = A.music_minecraft(total + 0.6)
music *= 0.03 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0, mutes=[(cues["creeper"]["start"] + 0.55, cues["n3"]["start"] - 0.1, 0.25)])
raw = mx.render(duck=0.55)

(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
