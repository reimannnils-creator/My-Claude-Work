"""Episode 12 (Minecraft stickman): "Fishing for boots" - timeline + events + sound mix.

He casts, catches a pair of leather boots, throws them behind him; again and again (each cycle faster),
"Two hours later." - camera pulls back: a mountain of boots.

Run:  python3 build_audio.py     (or ./make.sh 12_minecraft_fishing-boots from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.3},
    {"id": "f0", "voice": "voice/f0.mp3", "gap": 0.1},
    {"id": "c1", "pause": 1.4},                        # first bite, reel, boots in hand
    {"id": "fb1", "voice": "voice/fb1.mp3"},
    {"id": "c2", "pause": 2.0},                        # throw, recast, bite, reel
    {"id": "fb2", "voice": "voice/fb2.mp3"},
    {"id": "c3", "pause": 1.6},
    {"id": "fb3", "voice": "voice/fb3.mp3"},
    {"id": "c4", "pause": 1.25},
    {"id": "fb4", "voice": "voice/fb4.mp3"},
    {"id": "t4", "pause": 0.9},                        # last throw, recast
    {"id": "fl", "voice": "voice/fl.mp3", "gap": 0.1},
    {"id": "pb", "pause": 1.5},                        # camera pull-back continues
    {"id": "fe", "voice": "voice/fe.mp3", "gap": 0.5},
    {"id": "fol", "voice": "voice/fol.mp3"},
    {"id": "end", "pause": 0.7},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}

# offsets inside each cycle, measured from the end of the previous boots line: (cast, bite, reel, hand)
OFF = [None, (0.5, 1.15, 1.4, 1.7), (0.4, 0.85, 1.1, 1.35), (0.35, 0.65, 0.85, 1.05)]
throw = [en["fb1"], en["fb2"], en["fb3"], en["fb4"]]
cast = [st["f0"] + 0.25]
bite = [st["c1"] + 0.25]
reel = [st["c1"] + 0.6]
hand = [st["c1"] + 1.0]
for i in (1, 2, 3):
    p = throw[i - 1]
    cast.append(p + OFF[i][0]); bite.append(p + OFF[i][1]); reel.append(p + OFF[i][2]); hand.append(p + OFF[i][3])
cast.append(throw[3] + 0.55)                           # last recast while the time jump starts

E = dict(
    cast=cast, bite=bite, reel=reel, hand=hand, throw=throw,
    pb0=st["fl"] + 0.3, pb1=st["fe"] - 0.05, turn=st["fe"] - 0.35,
    follow=st["fol"] + 0.05,
)
E["reveal"] = E["pb0"] + 1.8
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


for c in cast:                                         # rod flick + bobber lands
    sfx(A.sfx_pop(380, 900), c + 0.04, 0.3)
    sfx(A.sfx_ding(1175, 0.35), c + 0.75, 0.25)
for b in bite:                                         # bobber dips twice
    sfx(A.sfx_tick(1500), b + 0.02, 0.5)
    sfx(A.sfx_tick(1500), b + 0.2, 0.5)
for i, r in enumerate(reel):
    sfx(A.sfx_pop(250, 800), r + 0.02, 0.4)            # reel in
    sfx(A.sfx_pop(900, 320), r + 0.12, 0.35)           # boots leave the water
    sfx(A.sfx_xp(), hand[i], 0.35)                     # experience, as in the game
for i, th in enumerate(throw):
    g = 0.7 if i == 2 else 0.4
    sfx(A.sfx_pop(760, 180), th + 0.22, g)             # thrown behind him
    t_land = th + 1.35                                 # lands far away - only where it does not sit on a spoken line
    if not any(c["speech"][0] - 0.15 < t_land < c["speech"][1] + 0.15 for c in cues.values() if "speech" in c):
        sfx(A.sfx_thud(0.25, 100, 45), t_land, 0.25)
sfx(A.sfx_ding(523.3, 1.0), st["fl"] + 1.2, 0.4)       # "Two hours later" chime (after the words)
sfx(A.sfx_ding(330.0, 0.8), E["reveal"], 0.4)          # sad reveal: two falling notes
sfx(A.sfx_ding(311.1, 1.0), E["reveal"] + 0.35, 0.4)
sfx(A.sfx_pop(), E["follow"], 0.35)

music = A.music_minecraft(total + 0.6, bpm=92, seed=12)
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
