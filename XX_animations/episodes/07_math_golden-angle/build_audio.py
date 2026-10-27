"""Episode 07 (Math Bites #5): "The golden angle" (simple version) - timeline + events + sound mix.

Run:  python3 build_audio.py
Voice lines (audio/voice/g1..g4.mp3, texts in voice_lines.json) are NOT regenerated here.
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.3},                       # the voice starts almost at once: frame 0 already shows the flower
    {"id": "g1", "voice": "voice/g1.mp3", "gap": 0.5},
    {"id": "g2", "voice": "voice/g2.mp3", "gap": 0.5},
    {"id": "g3", "voice": "voice/g3.mp3", "gap": 0.5},
    {"id": "g4", "voice": "voice/g4.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731  (start|end of i-th detected pause)

E = dict(
    # g1  "Why does a sunflower look so perfect?"                          flower (137.5 deg) grows seed by seed from frame 0
    grow0=0.0, grow1=at("g1", 2.2),
    # g2  "Each new seed turns by the same angle. | Turn a quarter circle, | and the seeds line up in four lines, with big gaps."
    collapse=at("g2", 0.0), swap90=at("g2", 0.45),      # flower folds in, label turns 90 deg (red)
    demo0=at("g2", 0.65), demo_dt=0.22,                  # seeds 1..8 placed, one angle step each
    zoom0=P("g2", 0, 1), zoom_d=1.05,                    # "Turn a quarter circle": zoom out, flower reforms at 90 deg
    regrow0=P("g2", 0, 1) + 0.8, regrow1=at("g2", 5.3), # arms are complete when "four lines" is said (estimated word time)
    gaps=at("g2", 5.95),                                 # "big gaps" (estimated word time)
    # g3  "Try one hundred thirty seven point five degrees, | and the seeds fill every gap."
    sweep0=at("g3", 0.35), sweep1=P("g3", 0, 0),         # angle glides 90 -> 137.5 while the number is spoken
    nogaps=P("g3", 0, 0) + 0.12,                         # number turns green + "no gaps" as the angle is reached
    # g4  "It is called the golden angle. | Nature found it. | Follow for more."
    to_title=at("g4", 0.05), title=at("g4", 0.75), nature=P("g4", 0, 1), follow=P("g4", 1, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


# hook + the flower growing seed by seed (soft rising ticks, tonal)
sfx(A.sfx_ding(784, 1.4), 0.0, 0.35)
for i in range(6):
    sfx(A.sfx_tick(1500 + 120 * i), 0.5 + i * 0.28, 0.35)
sfx(A.sfx_sparkle(), cues["g1"]["speech"][1] + 0.1, 0.45)            # after "perfect"
# g2: the flower folds in, label turns 90, seeds 1..8 are placed
sfx(A.sfx_thud(0.3, 150, 60), E["swap90"], 0.55)
for k in range(8):
    sfx(A.sfx_pop(560 + 55 * k, 240), E["demo0"] + k * E["demo_dt"], 0.38)
sfx(A.sfx_ding(659.3, 1.2), E["zoom0"] + 0.2, 0.4)                  # zoom out: four lines appear
sfx(A.sfx_ding(523.3, 1.2), E["regrow1"], 0.35)
sfx(A.sfx_thud(), E["gaps"], 0.6)                                    # "gaps"
# g3: the angle glides - a rising ladder of soft ticks, then the gaps close
for i in range(7):
    sfx(A.sfx_tick(1300 + 130 * i), E["sweep0"] + 0.1 + i * (E["sweep1"] - E["sweep0"] - 0.3) / 6, 0.35)
sfx(A.sfx_ding(1318.5, 1.3), E["sweep1"] + 0.05, 0.5)                # 137.5 reached
sfx(A.sfx_sparkle(), cues["g3"]["speech"][1] + 0.1, 0.45)       # after "gap"
# g4: title, nature, follow
sfx(A.sfx_pop(900, 300), E["title"], 0.5)
sfx(A.sfx_ding(1046.5, 1.4), cues["g4"]["speech"][0] + 0.05, 0.4)
sfx(A.sfx_sparkle(), E["nature"] + 0.1, 0.4)
sfx(A.sfx_pop(), E["follow"], 0.5)

music = A.music_math(total + 0.6, bpm=58, seed=7)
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
