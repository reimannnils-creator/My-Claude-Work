"""Episode 93 (Minecraft stickman): "Never dig straight down part 2 (realistic edition)".

Answer to @VOLTRONE5-u4n ("who gets diamonds under dirt") about episode 02. He digs a 1x1 shaft from the grass (Y 64):
dirt, stone ("Stone. Stone. More stone."), a time-lapse to deepslate at Y 0 (slower to mine: hardness 3 vs 1.5),
another time-lapse to Y -56, diamonds under his feet at Y -57 - and under them a cave with a lava lake. He falls in.

Run:  python3 build_audio.py     (or ./make.sh 93_minecraft_dig-down-realistic from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.2},
    {"id": "d0", "voice": "voice/d0.mp3", "gap": 0.15},
    {"id": "s1", "voice": "voice/s1.mp3", "gap": 0.3},     # grass, dirt, dirt
    {"id": "d1", "voice": "voice/d1.mp3", "gap": 0.5},     # stone, stone, more stone, then the time-lapse
    {"id": "d2", "voice": "voice/d2.mp3", "gap": 0.8},     # deepslate (slow), time-lapse to Y -56
    {"id": "s2", "voice": "voice/s2.mp3", "gap": 0.1},     # diamonds
    {"id": "d3", "voice": "voice/d3.mp3", "gap": 0.25},    # he mines the diamond ore he stands on
    {"id": "s3", "voice": "voice/s3.mp3", "gap": 0.3},     # in the lava
    {"id": "d4", "voice": "voice/d4.mp3"},
    {"id": "end", "pause": 0.9},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731

b = {64: st["s1"] + 0.75, 63: st["s1"] + 1.45, 62: st["s1"] + 2.1, 61: en["s1"] + 0.2,
     60: st["d1"] + 0.38, 59: P("d1", 0, 1) + 0.38, 58: P("d1", 1, 1) + 0.55}
FALL = 0.22
keys = [[0.0, 65]]
for y in (64, 63, 62, 61, 60, 59, 58):
    keys += [[b[y], y + 1], [b[y] + FALL, y]]
tl1a, tl1b = b[58] + 0.3, P("d2", 0, 1) + 0.5        # time-lapse 1: Y 58 -> 0, ends on "deepslate"
bD = st["d2"] + 2.75                                  # one deepslate block mined slowly: "Mining gets slower"
tl2a, tl2b = bD + 0.3, en["d2"] + 0.7                 # time-lapse 2: Y -1 -> -56
bDia = st["d3"] + 1.05                                # the diamond ore under his feet (Y -57)
keys += [[tl1a, 58], [tl1b, 0], [bD, 0], [bD + FALL, -1], [tl2a, -1], [tl2b, -56], [bDia, -56], [bDia + 0.5, -58.35]]
E = dict(
    keys=keys, breaks=[[y, t] for y, t in b.items()] + [[-1, bD], [-57, bDia]],
    mine_d=0.55, mine_slow=1.1, mine_dia=0.95,
    stamp=P("d0", 2, 1) + 0.05, card_out=st["s1"] - 0.1,
    tl1a=tl1a, tl1b=tl1b, tl2a=tl2a, tl2b=tl2b, bD=bD, bDia=bDia,
    happy=st["s2"], lava=bDia + 0.5, dead=st["d4"] - 0.1, follow=P("d4", 0, 1) + 0.05,
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL * (1.0 if free(t) else 0.3))


sfx(A.sfx_ding(784, 0.6), 0.0, 0.15)
sfx(A.sfx_thud(), E["stamp"], 0.6)                                  # REALISTIC EDITION stamp
for y, t0 in E["breaks"]:
    dur = E["mine_slow"] if y == -1 else E["mine_dia"] if y == -57 else E["mine_d"]
    for k in range(3):
        sfx(A.sfx_tick(900 if y < 0 else 1200), t0 - dur + k * dur / 3, 0.35)
    sfx(A.sfx_break(), t0, 0.5)
    sfx(A.sfx_thud(0.25, 110, 50), t0 + FALL, 0.3)
for k in range(14):                                                 # time-lapse picks
    sfx(A.sfx_tick(1000 + 30 * k), tl1a + (tl1b - tl1a) * k / 14, 0.18)
    sfx(A.sfx_tick(850 + 25 * k), tl2a + (tl2b - tl2a) * k / 14, 0.18)
sfx(A.sfx_whoosh(1.2, 300, 2500, rising=False), tl1a, 0.3)
sfx(A.sfx_whoosh(1.0, 250, 2200, rising=False), tl2a, 0.3)
sfx(A.sfx_sparkle(), E["happy"] - 0.15, 0.25)                        # diamonds!
sfx(A.sfx_fall(), bDia + 0.05, 0.5)
sfx(A.sfx_hiss(1.3), E["lava"], 0.12)                                # into the lava
sfx(A.sfx_fail_horn(), E["dead"], 0.35)
sfx(A.sfx_pop(), E["follow"], 0.35)

music = A.music_minecraft(total + 0.6, bpm=100, seed=93)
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
