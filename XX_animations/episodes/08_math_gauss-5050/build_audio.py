"""Episode 08 (Math Bites #6): "Gauss and 5050" - timeline + events + sound mix.

Run:  python3 build_audio.py
Voice lines (audio/voice/h1..h5.mp3, texts in voice_lines.json) are NOT regenerated here.
Word times inside a line are ESTIMATED from the voice envelope (dips between words), the pauses are detected.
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
    {"id": "h1", "voice": "voice/h1.mp3", "gap": GAP},
    {"id": "h2", "voice": "voice/h2.mp3", "gap": GAP},
    {"id": "h3", "voice": "voice/h3.mp3", "gap": GAP},
    {"id": "h4", "voice": "voice/h4.mp3", "gap": GAP},
    {"id": "h5", "voice": "voice/h5.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)

# --- running-sum ticker: n(t) = 2.2*tau + 0.9*tau^2 (tau = seconds since TICK0); one tick whenever n reaches the next integer
TICK0, TICK_END = 0.0, 4.45
tick_times = []
n = 1
while True:
    tau = (-2.2 + math.sqrt(2.2 ** 2 + 4 * 0.9 * n)) / (2 * 0.9)
    if TICK0 + tau > TICK_END:
        break
    tick_times.append(round(TICK0 + tau, 4))
    n += 1

E = dict(
    # h1  "Add the numbers from one to one hundred. | How long would that take you?"
    tick_times=tick_times, lab100=cues["h1"]["speech"][1] + 0.06, a_out=at("h2", -0.25), task_out=at("h3", 0.0),
    # h2  "A teacher gave this task to a class, | hoping for a quiet hour. | Nine-year-old Gauss answered in seconds."
    b1_in=at("h2", 0.1), b1_out=P("h2", 1, 1) + 0.05, teacher=at("h2", 0.3), pupils0=at("h2", 0.55),
    clock0=P("h2", 0, 1) + 0.03, clock1=P("h2", 1, 0) - 0.06, hour_lab=P("h2", 1, 0) + 0.01,
    b2_in=P("h2", 1, 1) - 0.05, b2_out=at("h3", -0.17), gauss=P("h2", 1, 1) + 0.9,
    sw0=P("h2", 1, 1) + 1.22, sw1=cues["h2"]["speech"][1] + 0.01, ans=cues["h2"]["speech"][1] + 0.16,
    # h3  "His trick: | write the numbers twice, the second row backwards. | Every column adds up to one hundred one."
    head=at("h3", 0.09), st0=P("h3", 0, 1) + 0.03, bl0=at("h3", 1.73), flip0=at("h3", 2.53), flip1=P("h3", 1, 1),
    drop0=P("h3", 1, 1), sweep0=P("h3", 1, 1) + 0.55, sweep1=P("h3", 1, 1) + 1.3, samples=[1, 2, 3, 50, 99, 100],
    big101=P("h3", 1, 1) + 1.25, c_out=at("h4", -0.15),
    # h4  "One hundred columns make ten thousand one hundred. | That counts everything twice, so take half: | five thousand fifty."
    stretch0=at("h4", 0.05), stretch1=at("h4", 0.95), br_top=at("h4", 0.1), br_side=at("h4", 0.55), area=at("h4", 1.11),
    lab1=P("h4", 0, 1) + 0.19, lab2=P("h4", 0, 1) + 0.65, twice_head=at("h4", 3.8), half=at("h4", 4.1), half_head=at("h4", 4.3),
    res=P("h4", 1, 1) + 0.05, res_out=at("h5", -0.5), rect_out=at("h5", -0.45),
    # h5  "Now you try: | one to one thousand. | A thousand times one thousand and one, divided by two: | five hundred ... | Follow for more."
    turn=at("h5", 0.08), cd0=P("h5", 0, 0) - 0.06, cd_dt=0.62, task=P("h5", 0, 1),
    f1000=P("h5", 1, 1) + 0.13, fx=P("h5", 1, 1) + 0.98, f1001=P("h5", 1, 1) + 1.28, fprod=P("h5", 1, 1) + 2.13,
    fdiv=P("h5", 1, 1) + 2.38, fres=P("h5", 2, 1) + 0.07, follow=P("h5", 3, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


# ---- h1: ticker
for i, tt in enumerate(tick_times):
    sfx(A.sfx_tick(900 + 22 * i), tt, 0.5)
sfx(A.sfx_pop(300, 110), E["lab100"], 0.7)                                   # "all 100 numbers: 1 min 40 s"
sfx(A.sfx_ding(523.25, 1.2), E["lab100"] + 0.05, 0.4)
# ---- h2: class, clock, stopwatch
sfx(A.sfx_pop(600, 250), E["teacher"], 0.35)
for i in range(16):
    sfx(A.sfx_pop(480 + 18 * i, 240), E["pupils0"] + i * 0.08, 0.22)
for i in range(12):                                                          # the clock hand sweeps one hour
    sfx(A.sfx_tick(1200 + 40 * i), E["clock0"] + i * (E["clock1"] - E["clock0"]) / 12, 0.35)
sfx(A.sfx_ding(783.99, 1.3), E["hour_lab"] + 0.05, 0.5)                      # "1 hour" (after the word hour)
sfx(A.sfx_pop(700, 280), E["gauss"], 0.3)
for i in range(7):                                                           # fast stopwatch
    sfx(A.sfx_tick(1500), E["sw0"] + i * (E["sw1"] - E["sw0"]) / 7, 0.4)
sfx(A.sfx_pop(260, 100), E["sw1"] + 0.03, 0.7)
sfx(A.sfx_ding(880.0, 1.3), E["sw1"] + 0.06, 0.5)
sfx(A.sfx_pop(500, 700), E["ans"], 0.4)
# ---- h3: staircases
for i in range(20):                                                          # yellow row rises: rising scale of ticks
    sfx(A.sfx_tick(700 + 40 * i), E["st0"] + 0.006 * 5 * i * 1.0 + 0.4 * i / 20, 0.3)
for i in range(20):                                                          # blue copy rises
    sfx(A.sfx_tick(600 + 32 * i), E["bl0"] + 0.005 * 5 * i + 0.4 * i / 20, 0.28)
sfx(A.sfx_pop(800, 300), E["flip0"], 0.35)                                   # "backwards": the row flips
for i in range(10):                                                          # yellow columns drop into place
    sfx(A.sfx_tick(1400 - 60 * i), E["drop0"] + 0.003 * 10 * i + 0.1, 0.3)
sfx(A.sfx_pop(220, 90), E["drop0"] + 0.85, 0.5)                              # rectangle closed
for i, k in enumerate(E["samples"]):                                         # sweep: one tick per sample column
    sfx(A.sfx_tick(900 + 140 * i), E["sweep0"] + i * (E["sweep1"] - E["sweep0"]) / len(E["samples"]), 0.45)
sfx(A.sfx_pop(500, 200), E["big101"], 0.3)
sfx(A.sfx_ding(1046.5, 1.4), cues["h3"]["speech"][1] + 0.05, 0.6)            # after "one hundred one"
# ---- h4: area, twice, half
sfx(A.sfx_pop(600, 250), E["br_top"], 0.3)
sfx(A.sfx_pop(500, 220), E["br_side"], 0.3)
sfx(A.sfx_pop(560, 240), E["area"], 0.3)
sfx(A.sfx_ding(659.25, 1.3), P("h4", 0, 0) + 0.04, 0.5)                      # after "ten thousand one hundred"
sfx(A.sfx_pop(700, 300), E["lab1"], 0.3)
sfx(A.sfx_pop(560, 250), E["lab2"], 0.3)
sfx(A.sfx_pop(650, 260), E["twice_head"], 0.3)
sfx(A.sfx_pop(420, 140), E["half"], 0.35)
for i in range(8):                                                           # 5050 counts up
    sfx(A.sfx_tick(900 + 90 * i), E["res"] + i * 0.09, 0.35)
sfx(A.sfx_ding(1046.5, 1.6), cues["h4"]["speech"][1] + 0.06, 0.7)            # after "fifty"
sfx(A.sfx_sparkle(), cues["h4"]["speech"][1] + 0.10, 0.4)
# ---- h5: your turn
sfx(A.sfx_pop(600, 250), E["turn"], 0.3)
for i, f in enumerate([880.0, 880.0, 1174.7]):                               # 3 - 2 - 1
    sfx(A.sfx_ding(f, 0.5), E["cd0"] + i * E["cd_dt"], 0.4)
for k in ("task", "f1000", "fx", "f1001", "fprod", "fdiv"):
    sfx(A.sfx_pop(620, 250), E[k], 0.28)
for i in range(10):                                                          # 500500 counts up
    sfx(A.sfx_tick(800 + 70 * i), E["fres"] + i * 0.13, 0.3)
sfx(A.sfx_ding(1318.5, 1.8), cues["h5"]["pauses"][2][1] + 0.0 + (cues["h5"]["pauses"][3][0] - cues["h5"]["pauses"][2][1]) + 0.04, 0.7)  # after "five hundred"
sfx(A.sfx_sparkle(), cues["h5"]["pauses"][3][0] + 0.08, 0.4)
sfx(A.sfx_pop(), E["follow"], 0.5)

music = A.music_math(total + 0.6, bpm=58, seed=6)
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
# The AAC encoder of the final mp4 overshot the mastered file by ~3.4 dB (true peak +1.5 dBFS with sample peak -1.9),
# so the mastered mix gets a short look-ahead limiter (ceiling 0.6) and +1.5 dB make-up gain -> about -14 LUFS, true peak < -2 dBFS in the mp4.
import subprocess  # noqa: E402
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(HERE / "audio" / "mix.wav"), "-af",
                "alimiter=limit=0.6:attack=3:release=40:level=0,volume=1.5dB", "-ar", "44100",
                str(HERE / "audio" / "mix_lim.wav")], check=True)
(HERE / "audio" / "mix_lim.wav").replace(HERE / "audio" / "mix.wav")
print(f"total {total:.2f}s, ticks {len(tick_times)}, events {len(E)}, audio ok")
