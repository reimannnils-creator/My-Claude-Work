"""Episode 42 (Minecraft stickman): "Where to find diamonds" (Y -59, lava below -54, strip mining) - timeline + events + sound mix. Voice: cedar.

Run:  python3 build_audio.py     (or ./make.sh 42_minecraft_diamond-level from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [{"id": "open", "pause": 0.5}]
for i in range(1, 5):
    SEQUENCE.append({"id": f"d{i}", "voice": f"voice/d{i}.mp3", "gap": 0.4})
SEQUENCE += [{"id": "d5", "voice": "voice/d5.mp3"}, {"id": "end", "pause": 1.0}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # d1 "Where do you find diamonds? | Not at the surface."   (surface crossed out; he starts digging down)
    no_surface=P("d1", 0, 1), dig0=P("d1", 0, 1) + 0.2,
    # d2 "Not at | y sixteen, | either."   (descent passes Y 16, one lonely ore)
    y16=P("d2", 0, 1), y16_end=S1("d2"),
    # d3 "The best level is | y minus fifty-nine."   (arrives at -59, the diamond frequency bars peak)
    best=P("d3", 0, 1), arrive=S1("d3") - 0.3,
    # d4 "But | below minus fifty-four, | caves fill with lava. | Be careful."
    line54=P("d4", 0, 1), lava=P("d4", 1, 1), careful=P("d4", 2, 1),
    # d5 "Strip mine right here. | Follow for more."
    strip0=S0("d5"), follow=P("d5", 0, 1) - 0.05,
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


n = 36                                                                             # digging down: hits while he descends
for i in range(n):
    sfx(A.sfx_hit(0.8 + 0.2 * (i % 3)), E["dig0"] + 0.1 + i * (E["arrive"] - E["dig0"]) / n, 0.1)
sfx(A.sfx_pop(500, 150), E["no_surface"], 0.2)
sfx(A.sfx_ding(1568, 0.9), E["best"] + 0.4, 0.25); sfx(A.sfx_sparkle(1568.0, 8, 0.05), E["arrive"], 0.25)
sfx(A.sfx_pop(300, 150), E["line54"], 0.2)
sfx(A.sfx_hiss(0.7), E["lava"], 0.07)
sfx(A.sfx_pop(500, 150), E["careful"] - 0.1, 0.08)
for k in range(3):
    sfx(A.sfx_break(), E["strip0"] + 0.3 + k * 0.5, 0.2)
    sfx(A.sfx_xp(), E["strip0"] + 0.45 + k * 0.5, 0.15)
sfx(A.sfx_pop(), E["follow"], 0.3)

music = A.music_minecraft(total + 0.6, bpm=100, seed=42)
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
