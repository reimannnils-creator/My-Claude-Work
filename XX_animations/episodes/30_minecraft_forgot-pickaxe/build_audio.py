"""Episode 30 (Minecraft stickman): "POV: you forgot your pickaxe at spawn" - he punches a diamond ore for 15 seconds and it drops nothing.

Run:  python3 build_audio.py     (or ./make.sh 30_minecraft_forgot-pickaxe from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.5},
    {"id": "b1", "voice": "voice/b1.mp3", "gap": 0.3},
    {"id": "b2", "voice": "voice/b2.mp3", "gap": 0.3},
    {"id": "b3", "voice": "voice/b3.mp3", "gap": 0.6},
    {"id": "b4", "voice": "voice/b4.mp3", "gap": 2.6},
    {"id": "b5", "voice": "voice/b5.mp3", "gap": 0.3},
    {"id": "b6", "voice": "voice/b6.mp3"},
    {"id": "end", "pause": 1.2},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # b1 "Diamonds! | Right there!"   (he walks in and sees the ore)
    see=S0("b1") + 0.05, glint=P("b1", 0, 1),
    # b2 "Wait. | Where is my pickaxe?"   (pats his pockets, a thought of the pickaxe far away at spawn)
    pat=S0("b2") + 0.05, think=P("b2", 0, 1) + 0.05,
    # b3 "Fine. | I'll use my hands."   (he starts punching)
    punch0=P("b3", 0, 1) + 0.05,
    # b4 "Come on... | come on..."   (the cracks grow while he punches, the block breaks right before b5)
    brk=at("b5", 0.0) - 0.15,
    # b5 "It dropped... | nothing."
    nothing=P("b5", 0, 1) + 0.05,
    # b6 "My pickaxe is still at spawn. | Follow for more."
    spawn=S0("b6") + 0.1, follow=P("b6", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


steps_t = 0.15
while steps_t < E["see"] - 0.1:                                                    # walking in
    sfx(A.sfx_thud(0.1, 150, 80), steps_t, 0.22); steps_t += 0.34
sfx(A.sfx_ding(1318.5, 0.7), E["see"] + 0.25, 0.2)                                 # glint on the ore
sfx(A.sfx_pop(500, 200), E["pat"], 0.2)
sfx(A.sfx_pop(900, 300), E["think"], 0.2)
n = 20                                                                             # punches on the ore (quiet under the voice)
for i in range(n):
    t = E["punch0"] + i * (E["brk"] - E["punch0"]) / n
    sfx(A.sfx_hit(0.8 + 0.25 * i / n), t, 0.2 if S0("b4") - 0.05 < t < S1("b4") + 0.05 else 0.4)
sfx(A.sfx_pop(260, 90), E["brk"], 0.4); sfx(A.sfx_pop(900, 380), E["brk"] + 0.03, 0.3)   # the block breaks, nothing drops
sfx(A.sfx_pop(260, 90), E["nothing"] - 0.1, 0.18)
sfx(A.sfx_pop(), E["follow"] - 0.05, 0.3)

music = A.music_minecraft(total + 0.6, bpm=100, seed=30)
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
