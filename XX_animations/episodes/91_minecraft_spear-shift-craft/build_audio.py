"""Episode 91 (Minecraft stickman): "Shift-craft part 2: the spear" (sequel to episode 15, wish of @FreddyPizzeriaGolden).

A diamond spear (Java 1.21.11) is crafted from 1 diamond + 2 sticks in a diagonal. He crafts exactly one by hand,
then drops his whole stacks into the recipe "for one more" and shift-clicks: 31 more spears, until the sticks run out.
64 diamonds + 64 sticks: 1 by hand (63 / 62 left), shift-click makes min(63, 31, 31) = 31 -> 32 spears, 32 diamonds left.

Run:  python3 build_audio.py     (or ./make.sh 91_minecraft_spear-shift-craft from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

D0, S0 = 64, 64
d, s = D0 - 1, S0 - 2                       # after the hand-made spear
N_SHIFT = min(d, s // 2, s // 2)
assert (N_SHIFT, 1 + N_SHIFT, d - N_SHIFT) == (31, 32, 32)

SEQUENCE = [
    {"id": "open", "pause": 0.2},
    {"id": "n1", "voice": "voice/n1.mp3", "gap": 0.1},     # comment card, then the recipe
    {"id": "s1", "voice": "voice/s1.mp3", "gap": 0.15},    # one spear by hand
    {"id": "s2", "voice": "voice/s2.mp3", "gap": 0.05},    # whole stacks into the grid
    {"id": "n2", "voice": "voice/n2.mp3"},                 # SHIFT
    {"id": "flood", "pause": 1.0},                         # the spears pour into the inventory
    {"id": "s3", "voice": "voice/s3.mp3", "gap": 0.25},
    {"id": "n3", "voice": "voice/n3.mp3"},
    {"id": "end", "pause": 0.8},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731

H = st["s1"]                                 # the hand craft
M = st["s2"]                                 # the stacks go in
GO = st["n2"] + 0.25
flood, t = [], GO + 0.15
for i in range(N_SHIFT):
    flood.append(t); t += 0.12 * 0.96 ** i
E = dict(
    card_out=P("n1", 0, 0) + 0.25, hint=P("n1", 0, 1) + 0.05, hint_d=P("n1", 0, 1) + 0.45, hint_s=P("n1", 0, 1) + 1.1,
    h_d=H + 0.25, h_s1=H + 0.6, h_s2=H + 0.9, h_res=H + 1.05, h_take=H + 1.75, h_put=H + 2.05,
    m_dpick=M + 0.05, m_dput=M + 0.35, m_spick=M + 0.75, m_spress=M + 1.0, m_srel=M + 1.25,
    shift_on=M + 1.35, go=GO, flood=flood, flood_end=flood[-1] + 0.2,
    shock=st["s3"] - 0.05, sticks=st["n3"] + 0.9, left=P("n3", 0, 0) - 0.3, follow=P("n3", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL * (1.0 if free(t) else 0.35))


sfx(A.sfx_ding(784, 1.0), 0.05, 0.5)                               # the comment card
for k in ("hint_d", "hint_s"):
    sfx(A.sfx_pop(900, 500), E[k], 0.3)
for k in ("h_d", "h_s1", "h_s2"):                                   # one diamond, two sticks
    sfx(A.sfx_tick(2000), E[k], 0.4)
sfx(A.sfx_ding(1568, 0.6), E["h_res"], 0.35)                       # the spear appears
sfx(A.sfx_tick(2200), E["h_take"], 0.35); sfx(A.sfx_pop(700, 300), E["h_put"], 0.35)
for k in ("m_dpick", "m_dput", "m_spick", "m_spress", "m_srel"):
    sfx(A.sfx_tick(2300), E[k], 0.3)
sfx(A.sfx_pop(400, 900), E["shift_on"], 0.3)
sfx(A.sfx_hit(1.3), E["go"], 0.45)                                  # the shift-click
for i, t0 in enumerate(flood):
    sfx(A.sfx_pop(600 + 25 * i, 300 + 12 * i), t0, 0.3)
    if i % 4 == 0:
        sfx(A.sfx_ding(1318.5 * (1 + i / 50), 0.25), t0, 0.12)
sfx(A.sfx_pop(300, 120), E["flood_end"] + 0.1, 0.4)
sfx(A.sfx_fail_horn(), E["shock"] - 0.45, 0.3)
sfx(A.sfx_pop(), E["follow"], 0.35)

music = A.music_minecraft(total + 0.6, bpm=108, seed=91)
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
