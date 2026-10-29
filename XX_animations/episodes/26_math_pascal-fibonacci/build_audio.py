"""Episode 26 (Math Bites #14): "Pascal's triangle hides the Fibonacci numbers" - timeline + events + sound mix.

Run:  python3 build_audio.py     (or ./make.sh 26_math_pascal-fibonacci from XX_animations/)
Voice lines (audio/voice/p1..p5.mp3, texts in voice_lines.json) are generated once and not touched here.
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
    {"id": "p1", "voice": "voice/p1.mp3", "gap": GAP},
    {"id": "p2", "voice": "voice/p2.mp3", "gap": GAP},
    {"id": "p3", "voice": "voice/p3.mp3", "gap": GAP},
    {"id": "p4", "voice": "voice/p4.mp3", "gap": GAP},
    {"id": "p5", "voice": "voice/p5.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)

E = dict(
    # p1  "Pascal's triangle. | Every number is the sum of the two above it."
    rows0=0.65, row_dt=0.29, ex=P("p1", 0, 1) + 0.25,
    # p2  "Now add the numbers along the slanted lines."
    slant=at("p2", 0.15),
    # p3  "One. One. Two. Three. Five. Eight. Thirteen. | The Fibonacci numbers."   (diagonals 0..6 with the words, 7..9 after the pause)
    diag0=cues["p3"]["speech"][0] + 0.05, diag_dt=0.34, diag7=P("p3", 0, 1) + 0.0,
    # p4  "Each slanted line adds up to the two lines before it. | That is exactly the Fibonacci rule."
    r13=at("p4", 0.45), r21=at("p4", 1.35), r34=at("p4", 2.15), rule=P("p4", 0, 1) + 0.05,
    # p5  "Two famous patterns, hiding in one triangle. | Follow for more."
    both=at("p5", 0.1), follow=P("p5", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
for i in range(10):                                                                # rows of the triangle
    sfx(A.sfx_tick(1300 + 55 * i), E["rows0"] + i * E["row_dt"], 0.25)
sfx(A.sfx_ding(1318.5, 0.9), E["ex"] + 0.1, 0.45)                                  # 3 + 3 = 6
sfx(A.sfx_pop(520, 220), E["slant"], 0.3)
for d in range(10):                                                                # the diagonals and their sums
    t = E["diag0"] + d * E["diag_dt"] if d < 7 else E["diag7"] + (d - 7) * 0.35
    sfx(A.sfx_pop(500 + 45 * d, 800 + 45 * d), t, 0.25)
for t, f in ((E["r13"], 1046.5), (E["r21"], 1175), (E["r34"], 1318.5)):          # 5 + 8 = 13 ...
    sfx(A.sfx_ding(f, 0.7), t + 0.1, 0.35)
sfx(A.sfx_sparkle(), E["rule"] + 0.1, 0.3)
sfx(A.sfx_ding(1318.5, 1.0), E["both"] + 0.4, 0.4)
sfx(A.sfx_pop(), E["follow"], 0.45)

music = A.music_math(total + 0.6, bpm=58, seed=26)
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
