"""Episode 34 (Math Bites #20): "The biggest number with three nines" - timeline + events + sound mix.

Run:  python3 build_audio.py     (or ./make.sh 34_math_three-nines from XX_animations/)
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
    {"id": "n1", "voice": "voice/n1.mp3", "gap": GAP},
    {"id": "n2", "voice": "voice/n2.mp3", "gap": GAP},
    {"id": "n3", "voice": "voice/n3.mp3", "gap": GAP},
    {"id": "n4", "voice": "voice/n4.mp3", "gap": GAP},
    {"id": "n5", "voice": "voice/n5.mp3", "gap": GAP},
    {"id": "n6", "voice": "voice/n6.mp3", "gap": 1.2},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # n1  "What is the biggest number you can write with three nines? | No plus, no times. | Only nines, and powers."
    nines=[0.7, 1.05, 1.4], nosigns=P("n1", 0, 1) + 0.05, powers=P("n1", 1, 1) + 0.05,
    # n2  "Most people say nine hundred ninety-nine."
    r1=S0("n2") + 0.1,
    # n3  "But ninety-nine to the power of nine is bigger. | Over nine hundred quadrillion."
    r2=S0("n3") + 0.1, v2=P("n3", 0, 1) + 0.0,
    # n4  "Nine to the power of ninety-nine is bigger still. | It has ninety-five digits."
    r3=S0("n4") + 0.1, v3=P("n4", 0, 1) + 0.0,
    # n5  "But the winner is nine to the power of nine to the power of nine. | A number with over three hundred sixty-nine million digits."
    r4=S0("n5") + 0.1, inner=S0("n5") + 2.0, v4=P("n5", 0, 1) + 0.0, v4_end=S1("n5") - 0.2,
    # n6  "Same three nines. | Unimaginably bigger. | Follow for more."
    same=S0("n6") + 0.05, follow=P("n6", 1, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
for t in E["nines"]:
    sfx(A.sfx_pop(700, 280), t, 0.3)
sfx(A.sfx_thud(0.25, 150, 70), E["nosigns"] + 0.05, 0.35)
sfx(A.sfx_pop(500, 900), E["powers"], 0.3)
for k, f in (("r1", 784), ("r2", 988), ("r3", 1175), ("r4", 1318.5)):
    sfx(A.sfx_pop(600, 250), E[k], 0.3)
for k, f in (("v2", 988), ("v3", 1175)):
    sfx(A.sfx_ding(f, 0.8), E[k] + 0.1, 0.35)
sfx(A.sfx_pop(900, 300), E["inner"], 0.3)
for i in range(18):                                                                # the digit counter races up
    sfx(A.sfx_tick(900 + 60 * i), E["v4"] + i * (E["v4_end"] - E["v4"]) / 18, 0.18)
sfx(A.sfx_ding(1568, 1.4), E["v4_end"] + 0.1, 0.45)
sfx(A.sfx_pop(500, 900), E["same"], 0.3)
sfx(A.sfx_pop(), E["follow"], 0.4)

music = A.music_math(total + 0.6, bpm=58, seed=34)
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
