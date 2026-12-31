"""Episode 09 (Math Bites #7): "Exponential growth - fold a sheet of paper 42 times" - timeline + events + sound mix.

Run:  python3 build_audio.py
Voice lines (audio/voice/p1..p5.mp3, texts in voice_lines.json) are NOT regenerated here.

Word timing: the detected pauses of each clip (pipeline/audio_lib.analyse_voice) are exact, the position of single
words INSIDE a phrase is estimated from syllable counts (see WORKLOG section 3).
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

GAP = 0.6
SEQUENCE = [
    {"id": "open", "pause": 0.9},
    {"id": "p1", "voice": "voice/p1.mp3", "gap": GAP},
    {"id": "p2", "voice": "voice/p2.mp3", "gap": GAP},
    {"id": "p3", "voice": "voice/p3.mp3", "gap": 1.1},   # longer gap: the "last fold = everything before" panel needs reading time
    {"id": "p4", "voice": "voice/p4.mp3", "gap": GAP},
    {"id": "p5", "voice": "voice/p5.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)

T0 = 1e-4                                   # sheet thickness in metres
n_burj = math.log2(828 / T0)                # fold count at which the stack passes the Burj Khalifa (22.98)
n_space = math.log2(100e3 / T0)             # ... passes the edge of space, 100 km (29.90)
moon_frac = 384400e3 / (T0 * 2 ** 42)       # Moon height / fold-42 height (0.874), the linear bar crosses it there

FOLD_DUR = [0.65, 0.55, 0.45]
folds = [P("p1", 1, 1), P("p1", 3, 1), P("p1", 5, 1)]
TW_CLIMB0, TW_N23 = P("p2", 6, 1) - 0.25, P("p2", 7, 0)          # counter 10 -> 23 in the tower
N30_0, N30 = at("p3", 0.2), at("p3", 1.05)                      # counter 23 -> 30
B42, B42_D = at("p4", 1.75), 0.85

E = dict(
    # p1  "Take a sheet of paper, | a tenth of a millimeter thick. | Fold it in half: | twice as thick. | Again: | four times. | Again: | eight."
    folds=folds, fold_dur=FOLD_DUR, x2=[f + d for f, d in zip(folds, FOLD_DUR)], thick_in=P("p1", 0, 1),
    # p2  "This is exponential growth. | Every step doubles. | After seven folds you hold a thick notebook. | After ten, | the width of your hand. | After twenty-three, | taller than the tallest building in the world."
    p2_title=at("p2", 0.05), p2_sub=at("p2", 0.85), p2_nums=at("p2", 0.7),
    bar0=P("p2", 0, 1), bar_dt=0.09, x2_big=P("p2", 0, 1), x2_big_end=P("p2", 1, 1) + 0.3,
    b7=P("p2", 1, 1) + 0.4, notebook=P("p2", 2, 1), b10=P("p2", 4, 1) + 0.4, hand=P("p2", 5, 1) + 0.5,
    tw_in=P("p2", 6, 0) + 0.05, tw_climb0=TW_CLIMB0, tw_n23=TW_N23,
    burj_x=TW_CLIMB0 + (n_burj - 10) / 13 * (TW_N23 - TW_CLIMB0),
    # p3  "Thirty folds reach space. | Doubling looks slow at first, then it explodes."
    space_show=at("p3", 0.0), n30_0=N30_0, n30=N30,
    space_x=N30_0 + (n_space - 23) / 7 * (N30 - N30_0),
    lin_in=P("p3", 0, 1) - 0.12, l_start=P("p3", 0, 1) + 0.1, l_dt=0.045, flat_note=P("p3", 0, 1) + 0.45,
    title2=P("p3", 0, 1) + 1.28, boom0=P("p3", 0, 1) + 1.28, boom_dt=0.16, split=cues["p3"]["speech"][1] + 0.05, leg2=cues["p3"]["speech"][1] + 0.4,
    # p4  "Forty-two folds, | and the stack reaches past the Moon. | Only forty-two."
    s5_in=at("p4", -0.1), t42=at("p4", 0.1), b40=at("p4", 0.35), b41=at("p4", 0.85), short=at("p4", 1.1),
    moon_line=at("p4", 1.2), b42=B42, b42_d=B42_D, b42_x=B42 + moon_frac * B42_D, only=P("p4", 0, 1),
    # p5  "That is why exponential growth beats our intuition. | Follow for more."
    s6_in=at("p5", -0.1), p5_title=at("p5", 0.1), row0=at("p5", 0.45), row_dt=0.2, times=at("p5", 1.5), num=at("p5", 1.75),
    intuition=P("p5", 0, 1) + 0.08, reality=P("p5", 1, 0) + 0.02, follow=P("p5", 1, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


speech_end = lambda cid: cues[cid]["speech"][1]   # noqa: E731

sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                       # hook
# --- p1: three folds, each crease ticks and the x2 pops after the fold has landed
sfx(A.sfx_tick(1500), E["thick_in"] + 0.1, 0.5)
for k in range(3):
    sfx(A.sfx_tick(1300 + 150 * k), folds[k] + 0.25, 0.5)
    sfx(A.sfx_pop(620 + 150 * k, 240), E["x2"][k] + 0.02, 0.45)
# --- p2: exponential growth, bars, notebook, hand, Burj Khalifa
sfx(A.sfx_pop(800, 280), E["p2_title"] + 0.05, 0.4)
for n in range(10):                                                       # the ten bars appear
    sfx(A.sfx_tick(1300 + 120 * n), E["bar0"] + n * E["bar_dt"] + 0.05, 0.4)
sfx(A.sfx_pop(900, 300), E["x2_big"] + 0.5, 0.35)
sfx(A.sfx_pop(1000, 320), E["b7"] + 0.05, 0.35)
sfx(A.sfx_ding(1046.5, 1.0), E["notebook"] + 0.1, 0.5)                    # "notebook" label
sfx(A.sfx_pop(1100, 340), E["b10"] + 0.05, 0.35)
sfx(A.sfx_ding(1175, 1.0), E["hand"] + 0.1, 0.45)                         # "hand" label
for k in range(8):                                                        # the tower climbs 10 -> 23
    sfx(A.sfx_tick(1200 + 130 * k), E["tw_climb0"] + 0.1 + k * 0.15, 0.35)
sfx(A.sfx_ding(1318.5, 1.2), E["burj_x"] + 0.12, 0.45)                     # passes the tallest building (in the pause)
# --- p3: space, then the linear picture slow -> explosion
for k in range(5):
    sfx(A.sfx_tick(1500 + 140 * k), E["n30_0"] + 0.1 + k * 0.17, 0.35)
sfx(A.sfx_ding(1568, 1.4), P("p3", 0, 0) + 0.02, 0.6)    # "space" reached (pause after the word)
for k in range(12):                                                       # bars 1..24 grow slowly
    sfx(A.sfx_tick(900 + 30 * k), E["l_start"] + 0.04 + k * 0.09, 0.22)
for k in range(6):                                                        # bars 25..30 explode: rising pops
    sfx(A.sfx_pop(520 + 110 * k, 220 + 40 * k), E["boom0"] + k * E["boom_dt"], 0.4)
sfx(A.sfx_thud(0.35, 120, 50), E["split"], 0.45)
sfx(A.sfx_ding(1318.5, 1.2), speech_end("p3") + 0.12, 0.55)
# --- p4: fold 41 is short, fold 42 crosses the Moon
sfx(A.sfx_pop(800, 280), E["t42"], 0.4)
sfx(A.sfx_tick(1500), E["b40"] + 0.1, 0.45)
sfx(A.sfx_tick(1750), E["b41"] + 0.1, 0.45)
sfx(A.sfx_thud(0.3, 140, 60), E["short"], 0.3)                            # "still short"
sfx(A.sfx_pop(700, 260), E["moon_line"], 0.4)
for k in range(8):                                                        # fold 42 climbs
    sfx(A.sfx_tick(1100 + 140 * k), E["b42"] + 0.05 + k * (E["b42_d"] / 8.5), 0.35)
sfx(A.sfx_sparkle(), P("p4", 0, 0) + 0.03, 0.5)                           # crossing flash, in the pause after "Moon"
sfx(A.sfx_pop(500, 200), E["only"] + 0.05, 0.4)
# --- p5: x2 chain, intuition vs reality, follow
sfx(A.sfx_pop(700, 260), E["p5_title"], 0.4)
for k in range(5):
    sfx(A.sfx_tick(1300 + 130 * k), E["row0"] + k * E["row_dt"] + 0.05, 0.4)
sfx(A.sfx_pop(900, 300), E["times"], 0.4)
sfx(A.sfx_ding(1046.5, 1.0), E["num"] + 0.1, 0.3)
sfx(A.sfx_pop(560, 220), E["intuition"], 0.4)
sfx(A.sfx_ding(1568, 1.4), E["reality"] + 0.1, 0.6)
sfx(A.sfx_pop(), E["follow"], 0.5)

music = A.music_math(total + 0.6, bpm=58, seed=9)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
DUCK_SFX = 0.9
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, DUCK_SFX)
raw = mx.render(duck=0.5, duck_sfx=DUCK_SFX)
A.export_stems(mx, HERE / "work" / "stems")

(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
