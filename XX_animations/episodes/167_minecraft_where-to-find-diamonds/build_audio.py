"""Episode 167 (Minecraft stickman): "Where to find diamonds" (peak at Y -59, few at Y 16, lava below -54, strip mining) - timeline + events + sound mix. Voice: spark.

Run:  python3 build_audio.py     (or ./make.sh 167_minecraft_where-to-find-diamonds from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "g1": "Where do you find diamonds? Not at the surface.",
    "g2": "At y sixteen, there are only a few.",
    "g3": "The best level is y minus fifty-nine.",
    "g4": "But below minus fifty-four, lava lakes wait. Be careful.",
    "g5": "Strip mine right here. Follow for more.",
}
SEQUENCE = [{"id": "open", "pause": 0.5}]
for k, g in zip(TXT, [0.4, 0.4, 0.7, 0.95, 0.0]):
    SEQUENCE.append({"id": k, "voice": f"voice/{k}.mp3", "gap": g} if g else {"id": k, "voice": f"voice/{k}.mp3"})
SEQUENCE += [{"id": "end", "pause": 1.8}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


E = dict(
    # g1 "Where do you find gold? | Not at the surface."   (surface crossed out; he starts digging down)
    no_surface=wp("g1", "Not at"), dig0=wp("g1", "Not at") + 0.2,
    # g2 "At y sixteen, there are only a few."   (descent passes Y 32, one lonely ore)
    y32=S0("g2") + 0.3,
    # g3 "The best level is y minus fifty-nine."   (arrives at -16, the gold frequency bars peak)
    best=wp("g3", "y minus"), arrive=S1("g3") - 0.2,
    # g4 "But below minus fifty-four, lava lakes wait. Be careful."   (the camera pans down to the lava, then back up)
    pan0=S0("g4") - 0.1, line54=S0("g4") + 1.0, lava=wp("g4", "lava lakes"), careful=wp("g4", "Be careful"), pan1=S1("g4") + 0.05,
    # g5 "Strip mine right here. | Follow for more."
    strip0=S0("g5") + 0.05, follow=wp("g5", "Follow") - 0.05,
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

music = A.music_minecraft(total + 0.6, bpm=100, seed=167)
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
