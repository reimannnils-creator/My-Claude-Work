"""Episode 29 (Minecraft stickman): "Never dig straight up!" - he pillars up under a lava lake, opens the last block, seals himself in.

Run:  python3 build_audio.py     (or ./make.sh 29_minecraft_dig-straight-up from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.5},
    {"id": "a1", "voice": "voice/a1.mp3", "gap": 0.35},
    {"id": "a2", "voice": "voice/a2.mp3", "gap": 0.3},
    {"id": "a3", "voice": "voice/a3.mp3", "gap": 0.1},
    {"id": "a4", "voice": "voice/a4.mp3", "gap": 0.5},
    {"id": "a5", "voice": "voice/a5.mp3", "gap": 0.4},
    {"id": "a6", "voice": "voice/a6.mp3"},
    {"id": "end", "pause": 1.2},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

cyc0 = P("a1", 0, 1)
cyc1 = S0("a3") - 0.1
E = dict(
    # a1 "Never dig straight up. | You never know what's above you."   (the lava lake is visible from the start; he digs on "You never know")
    # a2 "Easy. | One block at a time."   (four dig-and-pillar cycles: mine the block above, jump, place a block under his feet)
    cyc0=cyc0, cyc_dt=(cyc1 - cyc0) / 4,
    # a3 "Last one... | Lava! | Lava!"   (the last stone breaks, the lake is right behind it, lava pours down the shaft onto him)
    lastbreak=P("a3", 0, 0) + 0.05, reach=P("a3", 0, 0) + 0.5,
    # a4 "Quick, | block it!"   (ONE block placed above his head against the shaft wall: the flow is cut, the lava in the shaft drains away)
    place1=P("a4", 0, 1) + 0.05,
    # a5 "Phew. | That was close."   (zoom out: under a cobblestone cap, directly below the lava lake)
    zoom0=S0("a5") + 0.2, zoom1=S1("a5") + 0.8,
    # a6 "Always dig stairs instead. | Follow for more."
    stairs=S0("a6") + 0.05, follow=P("a6", 1, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.45


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(1046.5, 0.8), 0.15, 0.2)
for k in range(4):                                                                 # dig, jump, place - four times
    t0 = E["cyc0"] + k * E["cyc_dt"]
    for j in range(3):
        sfx(A.sfx_hit(0.8 + 0.1 * j), t0 + 0.1 + j * 0.16, 0.18)
    sfx(A.sfx_pop(900, 380), t0 + E["cyc_dt"] * 0.5, 0.22)                         # the block breaks
    sfx(A.sfx_thud(0.18, 150, 70), t0 + E["cyc_dt"] * 0.88, 0.22)                  # block placed under his feet
sfx(A.sfx_pop(900, 380), E["lastbreak"], 0.3)
for i in range(8):                                                                 # lava rumbles down the shaft
    sfx(A.sfx_pop(150 + 20 * i, 90), E["lastbreak"] + 0.05 + i * 0.12, 0.2)
sfx(A.sfx_thud(0.2, 160, 60), E["place1"], 0.28); sfx(A.sfx_pop(500, 200), E["place1"] + 0.03, 0.18)   # the block
sfx(A.sfx_pop(300, 900), E["place1"] + 0.3, 0.12)                                  # the flow stops
sfx(A.sfx_pop(300, 900), E["zoom0"] + 0.4, 0.1)
sfx(A.sfx_pop(), E["follow"] - 0.05, 0.3)

music = A.music_minecraft(total + 0.6, bpm=104, seed=29)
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
