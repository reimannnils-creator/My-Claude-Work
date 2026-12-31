"""Episode 20 (Minecraft stickman): "Ghast tears" - a crying ghast, a friend, a fireball, "Return to Sender".

Run:  python3 build_audio.py     (or ./make.sh 20_minecraft_ghast-tears from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.5},
    {"id": "l1", "voice": "voice/l1.mp3", "gap": 0.3},
    {"id": "l2", "voice": "voice/l2.mp3", "gap": 0.3},
    {"id": "l3", "voice": "voice/l3.mp3", "gap": 0.3},
    {"id": "l4", "voice": "voice/l4.mp3", "gap": 0.3},
    {"id": "l5", "voice": "voice/l5.mp3"},
    {"id": "end", "pause": 1.2},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731

shoot = cues["l4"]["speech"][1] + 0.14
E = dict(
    # l1  "A ghast is floating all alone in the Nether. | And it's crying."
    tears=P("l1", 3, 1) - 0.1,
    # l2  "Hey, buddy. | It's okay. | I'm here for you."
    walk0=at("l2", -0.25), arrive=P("l2", 0, 0), arms=P("l2", 1, 1),
    # l3  "See? | We're friends now!"
    happy=cues["l3"]["speech"][0], pet=P("l3", 0, 1),
    # l4  "Uh oh."  (the ghast charges, shoots, he punches the fireball back, it hits the ghast)
    charge0=at("l4", 0.0), shoot=shoot, hit=shoot + 0.4, back0=shoot + 0.48, boom=shoot + 0.88,
    # l5  "Sorry, buddy. | Follow for more."
    toast=cues["l5"]["speech"][0] + 0.12, drop=shoot + 1.15, pick=shoot + 1.85, follow=P("l5", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


t = E["tears"]
while t < E["happy"] - 0.2:                                                        # tears dripping
    sfx(A.sfx_ding(1568 + 120 * ((int(t * 10) % 3) - 1), 0.35), t, 0.14); t += 0.55
sfx(A.sfx_pop(500, 900), E["tears"] - 0.1, 0.25)
tt = E["walk0"] + 0.15
while tt < E["arrive"] - 0.1:                                                      # footsteps
    sfx(A.sfx_thud(0.1, 150, 80), tt, 0.22); tt += 0.28
sfx(A.sfx_ding(1318.5, 0.9), E["happy"] + 0.45, 0.25)                              # happy
sfx(A.sfx_sparkle(), E["pet"] + 0.3, 0.25)
for i in range(7):                                                                 # the ghast charges
    sfx(A.sfx_pop(180 + 90 * i, 420 + 110 * i), E["charge0"] + 0.1 + i * (0.5 - 0.05 * i) * 0.5, 0.25)
sfx(A.sfx_pop(900, 200), E["shoot"], 0.35)                                         # shot
sfx(A.sfx_hit(0.9), E["hit"] + 0.01, 0.8); sfx(A.sfx_ding(1046.5, 0.5), E["hit"] + 0.04, 0.3)   # punch
sfx(A.sfx_pop(1200, 300), E["back0"], 0.3)
sfx(A.sfx_thud(0.3, 170, 50), E["boom"] - 0.03, 0.32); sfx(A.sfx_hit(0.7), E["boom"] - 0.02, 0.3)       # the ghast is hit
sfx(A.sfx_pop(260, 90), E["drop"], 0.2)
sfx(A.sfx_pop(600, 1000), E["pick"], 0.22)
sfx(A.sfx_ding(1568, 0.5), E["toast"], 0.2)                                        # advancement toast
sfx(A.sfx_pop(), E["follow"] - 0.05, 0.3)

music = A.music_minecraft(total + 0.6, bpm=84, seed=20)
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
