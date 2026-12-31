"""Episode 25 (Minecraft stickman): "Happy ghast - the Nether fortress" (sequel to episode 24). Wild ghasts attack, he punches the fireballs back ("Return to Sender"), the third one bounces off the harness by itself.

Run:  python3 build_audio.py     (or ./make.sh 25_minecraft_happy-ghast-fortress from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.5},
    {"id": "w1", "voice": "voice/w1.mp3", "gap": 0.3},
    {"id": "w2", "voice": "voice/w2.mp3", "gap": 0.3},
    {"id": "w3", "voice": "voice/w3.mp3", "gap": 1.6},
    {"id": "w4", "voice": "voice/w4.mp3", "gap": 1.8},
    {"id": "w5", "voice": "voice/w5.mp3"},
    {"id": "end", "pause": 1.2},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

hit1 = P("w4", 0, 1) + 0.1                       # "Return to sen|der!"  - the punch lands on "sender"
hit2 = P("w4", 1, 1) + 0.55
boom2 = hit2 + 0.55
shoot3 = boom2 + 0.55
E = dict(
    # w1 "Back in the Nether. | This time, I'm not alone."     w2 "Nether fortress, | straight ahead."
    fort0=S0("w2") - 0.5,
    # w3 "Ghasts! | Hold on, buddy!"   (three wild ghasts appear and start to charge)
    spawn=[S0("w3") - 0.15, S0("w3") + 0.15, S0("w3") + 0.45], charge1=S1("w3") - 0.2,
    # w4 "Return to sender! | Return to sender!"   (punch 1 and punch 2; each fireball flies back and kills its ghast)
    shoot1=hit1 - 0.45, hit1=hit1, back1=hit1 + 0.1, boom1=hit1 + 0.55, toast=hit1 + 0.75,
    charge2=P("w4", 1, 0) - 0.2, shoot2=hit2 - 0.45, hit2=hit2, back2=hit2 + 0.1, boom2=boom2,
    # (silent) the third fireball bounces off the harness all by itself
    charge3=boom2 + 0.05, shoot3=shoot3, bounce=shoot3 + 0.45, back3=shoot3 + 0.55, boom3=shoot3 + 1.0,
    # w5 "Good boy! | Follow for more."
    hearts=S0("w5") - 0.1, follow=P("w5", 1, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(1046.5, 0.8), 0.15, 0.25)
sfx(A.sfx_ding(1318.5, 0.7), E["fort0"] + 0.1, 0.2)                                 # the fortress comes into view
for i, t in enumerate(E["spawn"]):                                                  # three wild ghasts
    sfx(A.sfx_pop(300 + 80 * i, 120), t, 0.25)
def charge(t0, n=7):                                                                # a ghast charges: tonal pulses that speed up
    for i in range(n):
        sfx(A.sfx_pop(180 + 90 * i, 420 + 110 * i), t0 + i * (0.42 - 0.04 * i), 0.18)
charge(E["charge1"] + 0.3, 5); charge(E["charge2"], 4); charge(E["charge3"], 5)
for k in ("shoot1", "shoot2", "shoot3"):
    sfx(A.sfx_pop(900, 200), E[k], 0.3)                                              # fireball leaves the ghast
for k in ("hit1", "hit2"):                                                          # punch
    sfx(A.sfx_hit(0.9), E[k], 0.28); sfx(A.sfx_ding(1046.5, 0.4), E[k] + 0.03, 0.1)
sfx(A.sfx_ding(2093, 0.6), E["bounce"], 0.35)                                       # "ping" off the harness
for k in ("back1", "back2", "back3"):
    sfx(A.sfx_pop(1200, 300), E[k], 0.22)
for k in ("boom1", "boom2", "boom3"):                                               # ghasts die
    sfx(A.sfx_thud(0.3, 170, 50), E[k] - 0.03, 0.3); sfx(A.sfx_hit(0.7), E[k] - 0.02, 0.28)
sfx(A.sfx_ding(1568, 0.5), E["toast"], 0.22)
sfx(A.sfx_sparkle(), E["hearts"] + 0.1, 0.22)
sfx(A.sfx_pop(), E["follow"] - 0.05, 0.3)

music = A.music_minecraft(total + 0.6, bpm=96, seed=25)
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
