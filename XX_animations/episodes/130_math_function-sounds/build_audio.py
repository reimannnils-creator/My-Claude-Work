"""Episode 130 (neon style, no voice): If math functions had a sound. Each function is sonified: the pitch follows the height of the curve while a dot travels along it
(pitch = 220 Hz * 2^(2.5 * yn), yn = height of the curve normalised to 0..1). Timbres: sin = sine, x^2 = triangle, floor(x) = plucked notes, 1/x / e^x / tan x = saw.
The same mapping is drawn on screen (oscilloscope shows the current pitch). Everything is synthesised with numpy.
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SR = A.SR
T0, SEG, LEAD, TRAIL = 1.7, 4.0, 0.3, 0.3   # first function starts at 1.7 s; each lasts 4 s; the dot moves from +0.3 s to +3.7 s
PI = math.pi
FUNCS = [   # name, x range, normalised pitch height, timbre
    ("sin", (0, 2 * PI), lambda x: (np.sin(x) + 1) / 2, "sine"),
    ("sq", (0, 3), lambda x: x ** 2 / 9, "tri"),
    ("floor", (0, 6), None, "pluck"),
    ("inv", (0.2, 4), lambda x: np.minimum(1 / x, 5) / 5, "saw"),
    ("exp", (0, 4), lambda x: (np.exp(x) - 1) / (np.exp(4) - 1), "saw"),
    ("tan", (0, 5.3), lambda x: (np.clip(np.tan(x), -4, 4) + 4) / 8, "saw"),
]
OUTRO = 3.4
SEQ = [{"id": "intro", "pause": T0}] + [{"id": n, "pause": SEG} for n, *_ in FUNCS] + [{"id": "outro", "pause": OUTRO}]
cues, total, clips = A.build_timeline(HERE, SEQ)
E = {f"s{i}": cues[n]["start"] for i, (n, *_ ) in enumerate(FUNCS)}
E.update(outro=cues["outro"]["start"], cta=cues["outro"]["start"] + 1.6)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)


def tone(yn, x0, x1, dur, timbre):
    n = int(dur * SR); t = np.arange(n) / SR
    yv = yn(x0 + (x1 - x0) * t / dur)
    f = 220.0 * 2 ** (2.5 * yv)
    ph = np.cumsum(f) / SR * 2 * PI
    if timbre == "sine":
        w = np.sin(ph) + 0.18 * np.sin(2 * ph)
    elif timbre == "tri":
        w = (2 / PI) * np.arcsin(np.sin(ph)) + 0.08 * np.sin(3 * ph)
    else:   # band-limited-ish saw: first harmonics only (f stays < 1.3 kHz)
        w = sum(np.sin(k * ph) / k ** 1.4 for k in range(1, 5)) * 0.8
    env = np.minimum(1, t / 0.04) * np.minimum(1, (dur - t) / 0.15)
    swell = 0.55 + 0.45 * yv if timbre == "saw" else 1.0
    return (w * env * swell * 0.4).astype(np.float32)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.5)
for i, (name, (x0, x1), yn, timbre) in enumerate(FUNCS):
    s = E[f"s{i}"]
    sfx(A.sfx_pop(), s, 0.4)
    d = SEG - LEAD - TRAIL
    if timbre == "pluck":   # floor(x): six notes of a major scale, one per step
        for k, semis in enumerate([0, 2, 4, 5, 7, 9]):
            mx.add_sfx(A.echo(A.pluck(220 * 2 ** (semis / 12), 0.9), 0.18, 0.3, 2, 0.5), s + LEAD + d * k / 6, 0.8)
    else:
        mx.add_sfx(A.echo(tone(yn, x0, x1, d, timbre), 0.2, 0.25, 2, 0.4), s + LEAD, 0.55)
sfx(A.sfx_sparkle(), E["outro"], 0.45); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
raw = mx.render(duck=0.0, duck_sfx=0.0)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
