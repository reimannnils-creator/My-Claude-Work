"""Episode 28 (Math Bites #16): "The Ulam spiral" - timeline + events + sound mix.

Run:  python3 build_audio.py     (or ./make.sh 28_math_ulam-spiral from XX_animations/)
Voice lines (audio/voice/u1..u6.mp3, texts in voice_lines.json) are generated once and not touched here.
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

GAP = 0.6
SEQUENCE = [
    {"id": "open", "pause": 0.5},
    {"id": "u1", "voice": "voice/u1.mp3", "gap": GAP},
    {"id": "u2", "voice": "voice/u2.mp3", "gap": GAP},
    {"id": "u3", "voice": "voice/u3.mp3", "gap": GAP},
    {"id": "u4", "voice": "voice/u4.mp3", "gap": GAP},
    {"id": "u5", "voice": "voice/u5.mp3", "gap": GAP},
    {"id": "u6", "voice": "voice/u6.mp3", "gap": 1.2},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # u1  "In nineteen sixty-three, | a mathematician got bored in a meeting, | and started doodling."   (numbers 1..49 in a spiral, then the primes circled)
    doodle0=0.65, doodle_dt=0.07, circle0=P("u1", 1, 1) + 0.05, circle_dt=0.08,
    # u2  "He wrote the numbers in a square spiral, and circled every prime."
    big0=S0("u2") + 0.05, big1=S0("u2") + 1.8, primes0=S0("u2") + 2.0, primes1=S1("u2") - 0.1,
    # u3  "Primes should look random. | But they line up along diagonals."
    random=S0("u3") + 0.05, diag0=P("u3", 0, 1) + 0.05, diag_dt=0.28,
    # u4  "Euler found that n squared plus n plus forty-one gives primes for forty numbers in a row."
    base=S0("u4") + 0.05, formula=S0("u4") + 0.4, euler0=S0("u4") + 1.5, euler_dt=0.062, n40=S1("u4") - 0.45,
    # u5  "Why some diagonals are so rich in primes is still only partly understood."
    why=S0("u5") + 0.2,
    # u6  "Follow for more."
    follow=S0("u6") - 0.05,
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
for i in range(24):                                                                # the doodled spiral
    sfx(A.sfx_tick(1200 + 40 * i), E["doodle0"] + i * E["doodle_dt"] * 2, 0.16)
for i in range(6):                                                                 # primes get circled
    sfx(A.sfx_pop(600 + 60 * i, 900 + 60 * i), E["circle0"] + i * 0.2, 0.2)
for i in range(18):                                                                # the big spiral grows
    sfx(A.sfx_tick(900 + 35 * i), E["big0"] + i * (E["big1"] - E["big0"]) / 18, 0.14)
for i in range(10):                                                                # primes light up
    sfx(A.sfx_tick(1500 + 70 * i), E["primes0"] + i * (E["primes1"] - E["primes0"]) / 10, 0.16)
sfx(A.sfx_pop(500, 200), E["random"], 0.25)
for i in range(6):                                                                 # diagonals appear
    sfx(A.sfx_ding(784 * (1.122 ** i), 0.7), E["diag0"] + i * E["diag_dt"], 0.3)
sfx(A.sfx_pop(500, 900), E["base"], 0.3)
sfx(A.sfx_pop(900, 300), E["formula"], 0.3)
for i in range(40):                                                                # 40 primes in a row
    sfx(A.sfx_tick(1000 + 30 * i), E["euler0"] + i * E["euler_dt"], 0.14)
sfx(A.sfx_thud(0.25, 150, 70), E["n40"] + 0.05, 0.4)                               # n = 40 breaks the spell
sfx(A.sfx_pop(500, 200), E["why"], 0.3)
sfx(A.sfx_pop(), E["follow"], 0.4)

music = A.music_math(total + 0.6, bpm=58, seed=28)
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
