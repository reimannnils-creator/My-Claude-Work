"""Episode 15 (Minecraft, original crafting-table GUI): shift-click crafting eats all the diamonds.

He crafts a diamond sword, axe, shovel and hoe, then spreads his remaining diamonds and sticks over the
pickaxe recipe and shift-clicks the result: Minecraft crafts as many pickaxes as the ingredients allow.
All counts are simulated exactly in scene.js (vanilla rules: drag-splitting, remainder stays on the cursor,
shift-click crafts repeatedly until the ingredients run out, result goes to hotbar right-to-left then inventory).

Run:  python3 build_audio.py     (or ./make.sh 15_minecraft_shift-craft from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.3},
    {"id": "s1", "voice": "voice/s1.mp3", "gap": 0.1},
    {"id": "s2", "voice": "voice/s2.mp3", "gap": 0.15},      # the four tools are crafted during these words
    {"id": "s3", "voice": "voice/s3.mp3"},                   # drag diamonds, drag sticks, shift-click at "Shift-click!"
    {"id": "flood", "pause": 2.9},                           # the pickaxes pour into the inventory
    {"id": "s4", "voice": "voice/s4.mp3", "gap": 0.25},
    {"id": "s5", "voice": "voice/s5.mp3", "gap": 0.2},
    {"id": "end", "pause": 1.0},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}

CYCLE = 0.46
P = st["s3"]
craft = [st["s2"] - 0.05 + i * CYCLE for i in range(4)]
FLOOD0 = P + 1.8
flood, t = [], FLOOD0 + 0.2
for i in range(18):
    flood.append(t); t += 0.2 * 0.93 ** i
E = dict(
    craft=craft, cycle=CYCLE,
    d_pick=P + 0.20, d_press=P + 0.55, d_rel=P + 0.86, d_back=P + 0.98,
    s_pick=P + 1.05, s_press=P + 1.35, s_rel=P + 1.52, s_back=P + 1.62,
    shift_on=P + 1.45, go=FLOOD0, flood=flood, flood_end=flood[-1] + 0.25,
    follow=cues["s5"]["pauses"][0][0] + 0.12 if cues["s5"]["pauses"] else st["s5"] + 2.2,
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


for t0 in craft:                                              # four quick crafts (soft, they sit under the words)
    for j in range(3):
        sfx(A.sfx_tick(1800 + 150 * j), t0 + 0.03 * j, 0.14)
    sfx(A.sfx_pop(500, 900), t0 + 0.18, 0.2)
    sfx(A.sfx_tick(2200), t0 + 0.28, 0.2)
    sfx(A.sfx_pop(700, 300), t0 + 0.42, 0.2)
for t0 in (E["d_pick"], E["d_back"], E["s_pick"], E["s_back"]):
    sfx(A.sfx_tick(2000), t0, 0.16)
for t0 in (E["d_press"] + 0.13, E["d_press"] + 0.26, E["s_press"] + 0.12):
    sfx(A.sfx_tick(2400), t0, 0.1)
sfx(A.sfx_pop(500, 1000), E["d_rel"], 0.16); sfx(A.sfx_pop(500, 1000), E["s_rel"], 0.16)
sfx(A.sfx_hit(1.3), E["go"], 0.4)                              # the shift-click
for i, t0 in enumerate(flood):                                # one pickaxe per craft, pitch rising
    sfx(A.sfx_pop(600 + 40 * i, 300 + 20 * i), t0, 0.3)
    if i % 3 == 0:
        sfx(A.sfx_ding(1318.5 * (1 + i / 36), 0.25), t0, 0.12)
sfx(A.sfx_pop(300, 120), E["flood_end"] + 0.1, 0.35)         # a hollow little "womp" when it is over
sfx(A.sfx_pop(), E["follow"], 0.35)

music = A.music_minecraft(total + 0.6, bpm=104, seed=15)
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
