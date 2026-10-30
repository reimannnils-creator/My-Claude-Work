"""Episode 32 (Math Bites #18): "The shortest proof that there is no biggest prime" - timeline + events + sound mix.

Run:  python3 build_audio.py     (or ./make.sh 32_math_no-biggest-prime from XX_animations/)
Voice lines (audio/voice/the voice lines.mp3, texts in voice_lines.json) are generated once and not touched here.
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
    {"id": "e1", "voice": "voice/e1.mp3", "gap": GAP},
    {"id": "e2", "voice": "voice/e2.mp3", "gap": GAP},
    {"id": "e3", "voice": "voice/e3.mp3", "gap": GAP},
    {"id": "e4", "voice": "voice/e4.mp3", "gap": GAP},
    {"id": "e5", "voice": "voice/e5.mp3", "gap": GAP},
    {"id": "e6", "voice": "voice/e6.mp3", "gap": GAP},
    {"id": "e7", "voice": "voice/e7.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

list0 = P("e2", 0, 1) + 0.55
E = dict(
    # e1  "Is there a biggest prime? | Here is the shortest proof that there is not."   (the first primes tick by)
    ticks0=0.6, tick_dt=0.08, q=P("e1", 0, 0),
    # e2  "Suppose the primes run out. | Say the full list is two, three, five, seven, eleven, thirteen."
    assume=S0("e2") + 0.05, list0=list0, list_dt=(S1("e2") - list0 - 0.35) / 5,
    # e3  "Multiply them all, and add one."
    prod=S0("e3") + 0.05, plus1=S0("e3") + 0.95,
    # e4  "This new number leaves a remainder of one for every prime on the list."
    rem0=S0("e4") + 0.2, rem_dt=0.5,
    # e5  "So it is prime, | or it has a prime factor that is not on the list. | Either way, the list was incomplete."
    either=S0("e5") + 0.05, case1=S0("e5") + 0.1, case2=P("e5", 0, 1) + 0.05, incomplete=P("e5", 1, 1) + 0.05,
    # e6  "Thirty thousand thirty-one is fifty-nine times five hundred nine. | Two brand-new primes."
    fact=S0("e6") + 0.1, newp=P("e6", 0, 1) + 0.02,
    # e7  "There is no biggest prime. | Follow for more."
    nobig=S0("e7") + 0.05, follow=P("e7", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
for i in range(25):                                                                # the first primes
    sfx(A.sfx_tick(1200 + 30 * i), E["ticks0"] + i * E["tick_dt"], 0.18)
sfx(A.sfx_pop(500, 200), E["q"] + 0.05, 0.25)
sfx(A.sfx_pop(500, 900), E["assume"], 0.25)
for i in range(6):                                                                 # the list of "all" primes
    sfx(A.sfx_pop(700 + 50 * i, 300), E["list0"] + i * E["list_dt"], 0.2)
sfx(A.sfx_pop(900, 300), E["prod"], 0.3); sfx(A.sfx_ding(1175, 0.8), E["plus1"] + 0.1, 0.4)
for i in range(6):                                                                 # remainder 1, 1, 1, ...
    sfx(A.sfx_tick(1500 + 70 * i), E["rem0"] + i * E["rem_dt"], 0.25)
for t in (E["case1"], E["case2"]):
    sfx(A.sfx_pop(700, 280), t, 0.25)
sfx(A.sfx_thud(0.25, 150, 70), E["incomplete"] + 0.1, 0.4)
sfx(A.sfx_pop(900, 300), E["fact"], 0.3); sfx(A.sfx_sparkle(), E["newp"] + 0.05, 0.3)
sfx(A.sfx_ding(1318.5, 1.2), E["nobig"] + 0.9, 0.45)
sfx(A.sfx_pop(), E["follow"], 0.4)

music = A.music_math(total + 0.6, bpm=58, seed=32)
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
