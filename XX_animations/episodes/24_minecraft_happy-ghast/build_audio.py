"""Episode 24 (Minecraft stickman): "Happy ghast" - the comment by @GardoGang: "hello make him save a happy gast".

He walks out of a Soul Sand Valley, finds a dried ghast, takes it along, hydrates it with water, it hatches into a baby happy ghast,
grows up, and they fly into the sunset together.  Credit "thanks GardoGang" stays small at the bottom.
Run:  python3 build_audio.py     (or ./make.sh 24_minecraft_happy-ghast from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.5},
    {"id": "k1", "voice": "voice/k1.mp3", "gap": 0.6},
    {"id": "k2", "voice": "voice/k2.mp3", "gap": 0.4},
    {"id": "k3", "voice": "voice/k3.mp3", "gap": 3.4},
    {"id": "k4", "voice": "voice/k4.mp3", "gap": 3.2},
    {"id": "k5", "voice": "voice/k5.mp3", "gap": 0.3},
    {"id": "k6", "voice": "voice/k6.mp3", "gap": 1.4},
    {"id": "k7", "voice": "voice/k7.mp3", "gap": 0.3},
    {"id": "k8", "voice": "voice/k8.mp3", "gap": 3.2},
    {"id": "k9", "voice": "voice/k9.mp3"},
    {"id": "end", "pause": 1.6},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # comment card on top, credit at the bottom
    card0=0.35, card1=3.7,
    # k1  "Soul Sand Valley. | Nothing here but sand, | and silence."     (he walks in)
    # k2  "Wait. | What is that?"                                          (he stops, sees the dried ghast)
    notice=S0("k2"), approach=P("k2", 0, 0),
    # k3  "A dried ghast. | Poor little guy. | Come with me."
    reach=S0("k3") - 0.1, kneel=P("k3", 0, 0), pet=P("k3", 0, 1), pick=P("k3", 1, 1) + 0.04,
    # after k3 (silent, 3.4 s): he walks through a Nether portal into the Overworld
    walk_p=P("k3", 1, 1) + 0.3, enter=P("k3", 1, 1) + 2.2, swap=P("k3", 1, 1) + 2.8,
    # k4  "Water. | Please work."   -> (Overworld, next to a pond) place the block; then four hydration stages in the silent gap
    place=S0("k4") + 0.05, hyd=[cues["k4"]["end"] + 0.35 + 0.75 * i for i in range(4)],
    # k5  "It's | hatching!"
    shake0=cues["k5"]["start"] - 0.7, pop=P("k5", 0, 1) + 0.1,
    # k6  "Hello, little one."   k7  "Look at you grow!"
    hello=S0("k6"), grow0=cues["k6"]["end"] + 0.05, grow1=S1("k7") + 0.2,
    # k8  "Ready for a ride?"  -> harness, mount, take off (silent), fly into the sun
    harness=S0("k8") - 0.05, mount=S1("k8") + 0.0, land=S1("k8") + 0.9, takeoff=S1("k8") + 1.25,
    # k9  "Thanks, GardoGang! | Follow for more."
    follow=P("k9", 0, 1),
)
E["pop_mid"] = S0("k7") - 0.25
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


steps(1.9, E["notice"] - 0.1, 0.5, 0.1, 130)                                    # walking in the sand
sfx(A.sfx_pop(500, 900), E["card0"] + 0.1, 0.2)
sfx(A.sfx_ding(1318.5, 0.6), E["notice"] + 0.05, 0.2)                           # "!"
steps(E["approach"] + 0.1, E["reach"], 0.45, 0.2, 130)
sfx(A.sfx_pop(700, 250), E["kneel"] + 0.1, 0.25)                                 # sad little pop
sfx(A.sfx_pop(600, 1000), E["pick"], 0.3)                                        # picked up
steps(E["walk_p"], E["enter"] - 0.1, 0.4, 0.2, 130); steps(E["swap"] + 0.1, E["place"] - 0.15, 0.32, 0.2, 90)
sfx(A.sfx_thud(0.25, 150, 60), E["place"] + 0.1, 0.35)                           # block placed
for i in range(5):                                                               # the portal hums and swallows him
    sfx(A.sfx_pop(160 + 25 * i, 80 + 20 * i), E["enter"] - 0.35 + i * 0.22, 0.2)
sfx(A.sfx_sparkle(), E["enter"] + 0.05, 0.22); sfx(A.sfx_ding(784, 1.2), E["swap"], 0.3)   # ... and spits him out in the Overworld
for i, t in enumerate(E["hyd"][1:]):                                            # three hydration stages
    sfx(A.sfx_ding(1046.5 * (1.25 ** i), 0.7), t, 0.3)
for i in range(10):                                                              # the egg shakes
    sfx(A.sfx_tick(900 + 90 * i), E["shake0"] + i * 0.06, 0.2)
sfx(A.sfx_pop(900, 200), E["pop"], 0.25); sfx(A.sfx_ding(1568, 0.8), S1("k5") + 0.05, 0.35); sfx(A.sfx_sparkle(), S1("k5") + 0.15, 0.25)   # hatch
sfx(A.sfx_ding(1318.5, 0.7), S1("k6") + 0.05, 0.2)
for i in range(9):                                                               # growing (not under the voice)
    tg = E["grow0"] + i * (E["grow1"] - E["grow0"]) / 9
    if not (S0("k7") - 0.1 < tg < S1("k7") + 0.1):
        sfx(A.sfx_pop(400 + 60 * i, 800 + 60 * i), tg, 0.15)
sfx(A.sfx_ding(1568, 0.3), E["pop_mid"] - 0.05, 0.25)
sfx(A.sfx_pop(500, 900), S0("k8") - 0.3, 0.2)
sfx(A.sfx_pop(300, 900), E["mount"] + 0.05, 0.25)                                 # jump
sfx(A.sfx_thud(0.2, 140, 70), E["land"], 0.3)                                      # landing on its back
for i in range(9):                                                               # take off: rising tonal swish
    sfx(A.sfx_pop(260 + 80 * i, 700 + 100 * i), E["takeoff"] + i * 0.28, 0.14)
sfx(A.sfx_ding(1046.5, 1.4), E["takeoff"] + 0.2, 0.3)
sfx(A.sfx_pop(), E["follow"] - 0.05, 0.3)

music = A.music_minecraft(total + 0.6, bpm=76, seed=24)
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
