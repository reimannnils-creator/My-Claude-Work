"""Episode 89 (Minecraft stickman): "Fishing part 3: how rare are boots really?" - timeline + events + sound mix.

Sunset at the lake. Boots, boots, boots - the narrator gives the real odds after every catch
(1 in 100, 1 in 10,000, 1 in 1,000,000), the camera pulls back to his pile of 50 boots: 1 in a googol.
Odds (Java Edition, no enchantments): junk 10 % of catches, boots weight 10 of 100 inside junk -> 1 %.

Run:  python3 build_audio.py     (or ./make.sh 89_minecraft_fishing-odds from XX_animations/)
"""
import pathlib
import sys
from fractions import Fraction

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

# the maths on screen
JUNK = {"lily_pad": 17, "leather_boots": 10, "leather": 10, "bone": 10, "water_bottle": 10, "string": 5,
        "fishing_rod": 2, "bowl": 10, "stick": 5, "ink_sac": 1, "tripwire_hook": 10, "rotten_flesh": 10}
P_BOOTS = Fraction(10, 100) * Fraction(JUNK["leather_boots"], sum(JUNK.values()))
assert sum(JUNK.values()) == 100 and P_BOOTS == Fraction(1, 100)
assert P_BOOTS ** 2 == Fraction(1, 10**4) and P_BOOTS ** 3 == Fraction(1, 10**6) and P_BOOTS ** 50 == Fraction(1, 10**100)

SEQUENCE = [
    {"id": "open", "pause": 0.25},
    {"id": "n0", "voice": "voice/n0.mp3", "gap": 0.05},   # cast 1 while he speaks
    {"id": "c1", "pause": 0.9},                          # bite, reel, boots in hand
    {"id": "s1", "voice": "voice/s1.mp3", "gap": 0.05},
    {"id": "t1", "pause": 0.3},                          # throw 1
    {"id": "n1", "voice": "voice/n1.mp3"},               # cycle 2 under the line
    {"id": "s2", "voice": "voice/s2.mp3", "gap": 0.05},
    {"id": "t2", "pause": 0.3},                          # throw 2
    {"id": "n2", "voice": "voice/n2.mp3"},               # cycle 3 under the line
    {"id": "s3", "voice": "voice/s3.mp3", "gap": 0.2},
    {"id": "t3", "pause": 0.5},                          # throw 3, the camera starts to pull back
    {"id": "n3", "voice": "voice/n3.mp3", "gap": 0.4},   # the pile, counted to 50
    {"id": "n4", "voice": "voice/n4.mp3", "gap": 0.3},   # 1 in a googol, the 100 zeros
    {"id": "s4", "voice": "voice/s4.mp3", "gap": 0.25},
    {"id": "n5", "voice": "voice/n5.mp3"},
    {"id": "end", "pause": 0.8},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731

throw = [st["t1"], st["t2"], st["t3"] + 0.05]
cast = [st["n0"] + 0.3] + [throw[i] + 0.45 for i in (0, 1)]
bite = [en["n0"] - 0.3] + [throw[i] + 0.85 for i in (0, 1)]
reel = [st["c1"] + 0.15] + [throw[i] + 1.05 for i in (0, 1)]
hand = [st["c1"] + 0.55] + [throw[i] + 1.35 for i in (0, 1)]

E = dict(
    cast=cast, bite=bite, reel=reel, hand=hand, throw=throw,
    odds=[hand[0], P("n1", 0, 1), P("n2", 0, 1)],          # 1 in 100 / 10,000 / 1,000,000
    lake=st["s3"] + 0.1,                                     # he stares at the lake
    pb0=st["t3"] + 0.2, pb1=P("n3", 0, 1) + 0.15,
    count0=P("n3", 0, 1) + 0.05, count1=en["n3"] - 0.1,      # boots 1..50 light up
    googol=st["n4"] + 1.3, one=P("n4", 1, 1) + 0.35, zeros0=P("n4", 1, 1) + 0.75, zeros1=en["n4"] - 0.05,
    lucky=st["s4"], unlucky=st["n5"], follow=P("n5", 0, 1) + 0.05,
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6


def free(t, pad=0.12):
    """True where t does not sit on a spoken line."""
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    """Effects on top of a spoken line are played at 30 % so they never mask the words."""
    mx.add_sfx(x, t, g * SFX_LEVEL * (1.0 if free(t) else 0.3))


for c in cast:                                         # rod flick + bobber lands
    sfx(A.sfx_pop(380, 900), c + 0.04, 0.3)
    sfx(A.sfx_ding(1175, 0.35), c + 0.75, 0.2)
for b in bite:                                         # bobber dips twice
    sfx(A.sfx_tick(1500), b + 0.02, 0.45)
    sfx(A.sfx_tick(1500), b + 0.2, 0.45)
for i, r in enumerate(reel):
    sfx(A.sfx_pop(250, 800), r + 0.02, 0.35)           # reel in
    sfx(A.sfx_pop(900, 320), r + 0.12, 0.3)            # boots leave the water
    sfx(A.sfx_xp(), hand[i], 0.3)
for th in throw:
    sfx(A.sfx_pop(760, 180), th + 0.22, 0.35)          # thrown over the shoulder
    if free(th + 1.35):
        sfx(A.sfx_thud(0.25, 100, 45), th + 1.35, 0.25)
for i, t0 in enumerate(E["odds"]):                     # the odds counter flips
    sfx(A.sfx_ding(880 * 1.25 ** i, 0.6), t0 + 0.05, 0.3)
sfx(A.sfx_cricket(2), E["lake"] + 1.0, 0.35)           # suspicious silence at the lake
sfx(A.sfx_whoosh(0.9, 200, 2400), E["pb0"], 0.35)      # camera pull-back
for k in range(10):                                    # counting the pile (every 5th boot ticks)
    sfx(A.sfx_tick(1300 + 60 * k), E["count0"] + (E["count1"] - E["count0"]) * (k + 1) / 10, 0.25)
sfx(A.sfx_ding(1568, 1.2), E["count1"] + 0.05, 0.35)
sfx(A.sfx_boom(1.6), E["googol"], 0.25)                # 1 in a googol
sfx(A.sfx_sparkle(1318.5, 10, 0.06), E["zeros0"], 0.3)
sfx(A.sfx_ding(330.0, 0.8), E["unlucky"] + 0.05, 0.35)  # sad: two falling notes
sfx(A.sfx_ding(311.1, 1.0), E["unlucky"] + 0.4, 0.35)
sfx(A.sfx_pop(), E["follow"], 0.35)

music = A.music_minecraft(total + 0.6, bpm=96, seed=89)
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
