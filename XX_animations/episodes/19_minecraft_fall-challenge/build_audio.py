"""Episode 19 (Minecraft stickman): "Fall challenge" - how far can you fall and survive?

Fall damage (Java): damage = ceil(distance - 3) half-hearts of 20 health points. 3 blocks -> 0, 10 -> 7 (3.5 hearts), 22 -> 19 (0.5 heart left),
23 -> 20 = dead.  A water bucket (or slime, or a hay bale: -80 %) cancels it.
Run:  python3 build_audio.py     (or ./make.sh 19_minecraft_fall-challenge from XX_animations/)
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

G_FALL = 104.0                                   # blocks / s^2 (sped up)
fall_t = lambda h: math.sqrt(2 * h / G_FALL)     # noqa: E731

SEQUENCE = [
    {"id": "open", "pause": 0.5},
    {"id": "g1", "voice": "voice/g1.mp3", "gap": 0.3},
    {"id": "g2", "voice": "voice/g2.mp3", "gap": 0.3},
    {"id": "g3", "voice": "voice/g3.mp3", "gap": 0.3},
    {"id": "g4", "voice": "voice/g4.mp3", "gap": 1.28},
    {"id": "g5", "voice": "voice/g5.mp3"},
    {"id": "end", "pause": 1.2},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731

land3 = P("g2", 1, 0) + 0.25
land10 = P("g2", 2, 1) - 0.04
land22 = P("g2", 4, 1) - 0.04
land23 = P("g3", 0, 0) + 0.1
fall100 = cues["g4"]["end"] - 0.1
E = dict(
    # g1  "Challenge! | How far can I fall | and still survive?"
    title=0.3,
    # g2  "Three blocks? | Free. | Ten blocks? | Ouch. | Twenty-two blocks? | Half a heart!"
    land3=land3, fall3=land3 - fall_t(3), up10_0=land3 + 0.12, up10_1=P("g2", 1, 1),
    land10=land10, fall10=land10 - fall_t(10), heal0=land10 + 0.35, up22_0=P("g2", 3, 0) + 0.02, up22_1=P("g2", 3, 1) - 0.02,
    land22=land22, fall22=land22 - fall_t(22),
    # g3  "Twenty-three blocks... | Well. | That's the limit."
    up23_0=cues["g2"]["end"] - 0.35, up23_1=at("g3", 0.0), land23=land23, fall23=land23 - fall_t(23), died=land23 + 0.15, died_end=cues["g3"]["speech"][1] + 0.1,
    # g4  "New plan! | One water bucket, | from a hundred blocks up."  (then a silent 100-block fall)
    bucket=P("g4", 0, 1) + 0.05, up100_0=P("g4", 1, 1), up100_1=cues["g4"]["end"] - 0.15, fall100=fall100, land100=fall100 + fall_t(100),
    # g5  "Zero damage! | Water, | hay, | or slime. | Follow for more!"
    zero=cues["g5"]["speech"][0], water=P("g5", 0, 1) + 0.03, hay=P("g5", 1, 1) + 0.03, slime=P("g5", 2, 1) + 0.03, follow=P("g5", 3, 1),
)
A.write_timeline(HERE, cues, total, E)
print("fall times: 3 %.2f  10 %.2f  22 %.2f  23 %.2f  100 %.2f s;  g5 starts speech at %.2f, land100 %.2f" % (fall_t(3), fall_t(10), fall_t(22), fall_t(23), fall_t(100), cues["g5"]["speech"][0], E["land100"]))

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(1046.5, 0.8), E["title"], 0.3)
for t, h, g in ((E["land3"], 3, .35), (E["land10"], 10, .4), (E["land22"], 22, .75), (E["land23"], 23, .9)):
    sfx(A.sfx_thud(0.3, 150 + h * 2, 60), t, g)                                  # landing thud (heavier with height)
    if h >= 10:
        sfx(A.sfx_pop(260, 90), t + 0.03, 0.45)                                  # "oof"
for t0, t1, n in ((E["up10_0"], E["up10_1"], 7), (E["up22_0"], E["up22_1"], 12), (E["up23_0"], E["up23_1"], 2), (E["up100_0"], E["up100_1"], 18)):
    for i in range(n):                                                           # the pillar of blocks grows
        sfx(A.sfx_pop(500 + 20 * i, 800), t0 + (t1 - t0) * i / n, 0.15)
sfx(A.sfx_ding(1318.5, 0.7), E["heal0"] + 0.6, 0.25)                            # hearts refill
for t in (E["fall3"] + 0.02, E["fall10"] + 0.02, E["fall22"] + 0.02, E["fall23"] + 0.02):
    sfx(A.sfx_fall(0.4), t, 0.25)
sfx(A.sfx_pop(420, 210), E["died"] - 0.1, 0.3); sfx(A.sfx_pop(360, 150), E["died"] + 0.2, 0.3)   # death: a short sad "wah wah"
sfx(A.sfx_pop(900, 300), E["bucket"], 0.4)
sfx(A.sfx_fall(1.3), E["fall100"], 0.35)                                         # the long fall
sfx(A.sfx_pop(300, 1100), E["land100"] - 0.03, 0.4)                             # splash
for t, f in ((E["water"], 1046.5), (E["hay"], 1175), (E["slime"], 1318.5)):
    sfx(A.sfx_pop(500, 900), t - 0.04, 0.3); sfx(A.sfx_ding(f, 0.5), t + 0.1, 0.2)
sfx(A.sfx_pop(), E["follow"] - 0.05, 0.3)

music = A.music_minecraft(total + 0.6, bpm=108, seed=19)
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
