"""Episode 18 (Minecraft stickman): "I'm new at YouTube ... so I animated what the top comment says!"

Room scene (host stickman, confused -> idea -> top comment), then the animated comment (stickman vs creeper
with a wooden sword, knockback sends the creeper far away where it explodes), back to the room, call for the
next comment.   Run:  python3 build_audio.py     (or ./make.sh 18_minecraft_top-comment from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

ANIM = 9.6
SEQUENCE = [
    {"id": "open", "pause": 0.3},
    {"id": "h1", "voice": "voice/h1.mp3", "gap": 0.1},
    {"id": "h2", "voice": "voice/h2.mp3", "gap": 0.3},
    {"id": "h3", "voice": "voice/h3.mp3", "gap": 0.25},
    {"id": "anim", "pause": ANIM},
    {"id": "h4", "voice": "voice/h4.mp3", "gap": 0.25},
    {"id": "h5", "voice": "voice/h5.mp3"},
    {"id": "end", "pause": 1.2},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
a0 = st["anim"]

E = dict(
    bulb=at("h2", 0.2), card_in=at("h2", 1.9), read0=at("h3", 0.1), read1=P("h3", 0, 0), okay=P("h3", 0, 1),
    card_out=cues["h3"]["speech"][1] + 0.1,
    anim0=a0, walk_end=a0 + 2.6, swell=a0 + 2.7, wind=a0 + 3.3, hit=a0 + 4.15, shades=a0 + 5.0, boom=a0 + 5.7, turn=a0 + 6.0, anim1=a0 + ANIM,
    sub=cues["h4"]["speech"][1] - 0.1, typing0=at("h5", 0.1), follow=P("h5", 1, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


def steps(t0, t1, every, g, lo=150):
    t = t0
    while t < t1:
        sfx(A.sfx_thud(0.1, lo, 80), t, g); t += every


sfx(A.sfx_ding(1318.5, 0.6), E["bulb"], 0.25)                                   # the idea
sfx(A.sfx_pop(500, 900), E["card_in"], 0.3); sfx(A.sfx_ding(1568, 0.8), E["card_in"] + 0.25, 0.22)   # a comment arrives
sfx(A.sfx_pop(), E["okay"], 0.25)
sfx(A.sfx_pop(1200, 300), E["card_out"], 0.3)                                   # card whooshes away
steps(a0 + 0.2, E["walk_end"], 0.42, 0.28, 120)                                 # the creeper walks in
for i in range(7):                                                              # the hiss, as a tonal pulse train that speeds up
    sfx(A.sfx_pop(180 + 90 * i, 420 + 110 * i), E["swell"] + i * (0.52 - 0.05 * i), 0.3)
sfx(A.sfx_pop(900, 200), E["wind"], 0.25)                                       # wind-up
sfx(A.sfx_pop(1500, 300), E["hit"] - 0.2, 0.4)                                  # the slash
sfx(A.sfx_hit(0.8), E["hit"], 0.8); sfx(A.sfx_ding(1046.5, 1.0), E["hit"] + 0.05, 0.4)   # impact
sfx(A.sfx_pop(1200, 150), E["hit"] + 0.2, 0.35)                                 # the creeper whistles through the air
sfx(A.sfx_ding(1568, 0.6), E["shades"], 0.3)                                    # sunglasses
sfx(A.sfx_boom(2.4), E["boom"], 0.7)                                            # far away boom
for i in range(6):
    sfx(A.sfx_hit(0.8 + 0.1 * (i % 3)), E["boom"] + 0.5 + i * 0.13, 0.22)
steps(E["turn"] + 0.2, E["anim1"] - 0.2, 0.46, 0.2)                             # he walks away
sfx(A.sfx_ding(1318.5, 0.8), E["sub"], 0.3); sfx(A.sfx_sparkle(), E["sub"] + 0.1, 0.25)   # "1 subscriber"
sfx(A.sfx_pop(), E["follow"] - 0.05, 0.3)

music = A.music_minecraft(total + 0.6, bpm=100, seed=18)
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
