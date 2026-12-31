"""Episode 17 (Math Bites #10): "The Koch snowflake" - timeline + events + sound mix.

Run:  python3 build_audio.py     (or ./make.sh 17_math_koch-snowflake from XX_animations/)
Voice lines (audio/voice/c1..c5.mp3, texts in voice_lines.json) are generated once and not touched here.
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
    {"id": "c1", "voice": "voice/c1.mp3", "gap": GAP},
    {"id": "c2", "voice": "voice/c2.mp3", "gap": GAP},
    {"id": "c3", "voice": "voice/c3.mp3", "gap": GAP},
    {"id": "c4", "voice": "voice/c4.mp3", "gap": GAP},
    {"id": "c5", "voice": "voice/c5.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)

E = dict(
    # c1  "Draw an equilateral triangle. | Cut each side into three, | and build a smaller triangle on the middle third."
    tri=0.25, thirds=P("c1", 0, 1) + 0.05, bump=P("c1", 1, 1), bump_d=1.5,
    # c2  "Repeat that, again and again. | Every step makes the border one third longer."
    step2=at("c2", 0.25), step3=at("c2", 0.8), step4=at("c2", 1.35), step5=P("c2", 0, 1) + 0.4, step6=P("c2", 0, 1) + 1.2,
    # c3  "After thirty steps, the border is more than five thousand times as long as at the start, | and it never stops growing."
    tick0=at("c3", 0.3), tick1=P("c3", 0, 0) - 0.15, inf=P("c3", 0, 1) + 0.05,
    # c4  "But the area stays small. | It never exceeds 1.6 times the original triangle. | The whole snowflake fits inside a circle."
    area0=at("c4", 0.15), grow0=P("c4", 0, 1) + 0.05, grow1=P("c4", 1, 0) - 0.3, circle=P("c4", 1, 1) + 0.05,
    # c5  "An endless border around a finite area. | Follow for more."
    border=at("c5", 0.1), area=at("c5", 1.0), follow=P("c5", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                        # hook
sfx(A.sfx_pop(500, 220), E["tri"] + 0.3, 0.3)
for i in range(3):                                                         # the thirds marks
    sfx(A.sfx_tick(1500 + 120 * i), E["thirds"] + 0.15 + i * 0.25, 0.3)
for i in range(3):                                                         # the three bumps grow
    sfx(A.sfx_pop(560 + 80 * i, 260), E["bump"] + 0.1 + i * 0.3, 0.45)
for i, k in enumerate(("step2", "step3", "step4", "step5", "step6")):      # every step
    sfx(A.sfx_pop(600 + 70 * i, 250), E[k], 0.28 if i < 3 else 0.42)
for i in range(10):                                                        # the counter runs to 30
    sfx(A.sfx_tick(1200 + 90 * i), E["tick0"] + i * (E["tick1"] - E["tick0"]) / 10, 0.2)
sfx(A.sfx_ding(1318.5, 1.2), E["tick1"] + 0.2, 0.5)                  # inside the pause after "at the start,"
sfx(A.sfx_pop(500, 200), E["inf"] - 0.2, 0.4)
sfx(A.sfx_pop(900, 300), E["area0"] + 0.1, 0.3)
for i in range(6):                                                         # the area gauge creeps up
    sfx(A.sfx_tick(1400 + 80 * i), E["grow0"] + i * (E["grow1"] - E["grow0"]) / 6, 0.25)
sfx(A.sfx_sparkle(), E["circle"] + 0.1, 0.5)                               # the circle closes around it
sfx(A.sfx_pop(500, 200), E["border"], 0.4)
sfx(A.sfx_pop(900, 300), E["area"], 0.4)
sfx(A.sfx_pop(), E["follow"], 0.45)

music = A.music_math(total + 0.6, bpm=58, seed=17)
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
