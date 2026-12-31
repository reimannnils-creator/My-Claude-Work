"""Episode 01 (Math): timeline + events + sound mix.

Run:  python3 build_audio.py
Writes timeline.json (read by scene.js) and audio/mix.wav (read by the renderer).
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.5},
    {"id": "m1", "voice": "voice/m1.mp3", "gap": 0.25},
    {"id": "m2", "voice": "voice/m2.mp3", "gap": 0.3},
    {"id": "m3", "voice": "voice/m3.mp3", "gap": 0.25},
    {"id": "m4", "voice": "voice/m4.mp3", "gap": 0.3},
    {"id": "m5", "voice": "voice/m5.mp3", "gap": 0.35},
    {"id": "m6", "voice": "voice/m6.mp3", "gap": 0.8},
]

cues, total, clips = A.build_timeline(HERE, SEQUENCE)
s = {k: v["speech"][0] for k, v in cues.items() if "speech" in v}  # first spoken instant per line

# ---- events: the one place where picture and sound timings are decided ----------
Z_K = 0.9  # zoom speed constant of the number-line scene: z(u) = Z_K * u^3


def digit_flood(t_first3, t_flood0, rate, n=400):
    """3 hand-timed digits, then an exponentially accelerating flood."""
    ts = list(t_first3)
    for k in range(4, n + 1):
        ts.append(t_flood0 + math.log(k - 2) / rate)
    return [round(x, 3) for x in ts]


E = dict(
    zeros=digit_flood([s["m1"] + 1.0, s["m1"] + 1.3, s["m1"] + 1.62], s["m1"] + 1.95, 2.2),
    red1_in=s["m1"] + 4.15, red1_out=s["m1"] + 4.95, q_in=s["m1"] + 5.2,
    m2_zoom0=s["m2"] + 1.1, m2_zk=Z_K, m2_flicker=s["m2"] + 3.4, m2_snap=s["m2"] + 5.72, m2_eq=s["m2"] + 5.9,
    nines=digit_flood([s["m3"] + 1.85, s["m3"] + 2.15, s["m3"] + 2.45], s["m3"] + 2.7, 2.8),
    m3_eq=s["m3"] + 3.95,
    m4_sec1=s["m4"] + 0.9, m4_third=s["m4"] + 2.2, m4_x3=s["m4"] + 3.5, m4_sec2=s["m4"] + 4.55,
    m4_sec3=s["m4"] + 5.0, m4_sum=s["m4"] + 5.55, m4_three=s["m4"] + 6.8, m4_one=s["m4"] + 8.65,
    m5_bar=[s["m5"] + 0.35, s["m5"] + 0.8, s["m5"] + 1.25, s["m5"] + 1.7], m5_bar_end=s["m5"] + 2.1,
    m5_sliver=s["m5"] + 2.65, m5_word=s["m5"] + 3.9, m5_graph=s["m5"] + 4.95, m5_h0=s["m5"] + 5.3,
    m5_calc=s["m5"] + 6.2,
    m6_river=s["m6"] + 0.7, m6_pi=s["m6"] + 1.6, m6_follow=s["m6"] + 2.96,
)
A.write_timeline(HERE, cues, total, E)

# ---- sound ---------------------------------------------------------------------
mx = A.Mixer(total)
mx.add_voice(clips)


SFX_LEVEL = 0.3   # effects are accents: they sit well below the voice and never bury a word


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


def thin(times, gap=0.09):
    """Keep ticks at least `gap` seconds apart so a dense flood never turns into crackle."""
    kept = []
    for t in times:
        if not kept or t - kept[-1] >= gap:
            kept.append(t)
    return kept


sfx(A.sfx_sparkle(1318.5, 5, 0.06), 0.1, 0.5)

# 0.000… : three typed digits, then a flood riser
for i, t in enumerate(E["zeros"][:3]):
    sfx(A.sfx_tick(1500 + 300 * i), t, 0.9)
for k, t in enumerate(thin(E["zeros"][3:60])):
    sfx(A.sfx_tick(min(2000 + 140 * k, 5200)), t, 0.35)
sfx(A.sfx_pop(), E["red1_in"], 0.9)
sfx(A.sfx_ding(784), E["red1_in"], 0.5)
sfx(A.sfx_pop(1100, 260), E["red1_out"], 0.5)
sfx(A.sfx_ding(988), E["q_in"], 0.6)
sfx(A.sfx_pop(900, 300), E["q_in"], 0.7)

# zoom toward zero
sfx(A.sfx_pop(), s["m2"] + 0.1, 0.8)
k, last = 1, -1.0
while True:
    tc = E["m2_zoom0"] + (k / Z_K) ** (1 / 3)
    if tc > E["m2_flicker"] + 0.6:
        break
    if tc - last >= 0.09:
        sfx(A.sfx_tick(1300 + 70 * k), tc, 0.4)
        last = tc
    k += 1
sfx(A.sfx_cricket(2), E["m2_flicker"] + 0.45, 0.9)
sfx(A.sfx_thud(0.22, 110, 50), E["m2_snap"], 0.35)   # short and soft: it lands right before the word "zero"
sfx(A.sfx_sparkle(1046.5, 6, 0.05), E["m2_eq"], 0.55)

# 0.999… = 1
for i, t in enumerate(E["nines"][:3]):
    sfx(A.sfx_tick(1500 + 300 * i), t, 0.9)
for k, t in enumerate(thin(E["nines"][3:50])):
    sfx(A.sfx_tick(min(2000 + 140 * k, 5200)), t, 0.3)
sfx(A.sfx_ding(1046.5), E["m3_eq"], 0.8)
sfx(A.sfx_sparkle(1568, 6, 0.05), E["m3_eq"], 0.6)

# thirds
for key, f in [("m4_sec1", 700), ("m4_sec2", 850), ("m4_sec3", 1000)]:
    sfx(A.sfx_pop(f, f / 3), E[key], 0.8)
sfx(A.sfx_pop(1000, 300), E["m4_x3"], 0.8)
sfx(A.sfx_tick(1800), E["m4_third"], 0.7)
sfx(A.sfx_tick(2200), E["m4_sum"], 0.7)
sfx(A.sfx_pop(), E["m4_three"], 0.7)
sfx(A.sfx_ding(1318.5), E["m4_one"], 0.8)
sfx(A.sfx_sparkle(1568, 7, 0.05), E["m4_one"], 0.7)

# gap / infinitesimal / calculus
for i, t in enumerate(E["m5_bar"]):
    sfx(A.sfx_pop(700 + 120 * i, 250), t, 0.7)
sfx(A.sfx_tick(2600), E["m5_bar_end"], 0.7)
sfx(A.sfx_ding(1174.7), E["m5_word"], 0.7)
sfx(A.sfx_ding(1318.5), E["m5_calc"], 0.7)
sfx(A.sfx_sparkle(1568, 6, 0.05), E["m5_calc"], 0.5)

# teaser
sfx(A.sfx_ding(1318.5), E["m6_pi"], 0.6)
sfx(A.sfx_pop(), E["m6_follow"], 0.9)
sfx(A.sfx_sparkle(1318.5, 6, 0.05), E["m6_follow"], 0.5)

music = A.music_math(total + 0.6)
music *= 0.022 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
DUCK_SFX = 0.9   # effects step back by ~20 dB while someone speaks
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, DUCK_SFX)
raw = mx.render(duck=0.55, duck_sfx=DUCK_SFX)

(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
