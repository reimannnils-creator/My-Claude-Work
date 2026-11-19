"""Episode 70 (Minecraft tip + story): "Never dig straight up under gravel." - the stickman digs up, the gravel above falls into the shaft and he suffocates inside it (Minecraft Wiki: when gravel falls on a
player or mob it can result in suffocation); second try: dig stairs, the gravel falls next to him. Voices: sunny (narrator) + honey (stickman).

Run:  python3 build_audio.py     (or ./make.sh 70_minecraft_gravel-trap from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

IDS = "g1,g2,g3,g4,g5,g6".split(",")
GAP = {"g1": 0.25, "g2": 1.0, "g3": 0.9, "g4": 0.9, "g5": 0.5, "g6": 1.2}     # g2 gap = the gravel falls, g3 gap = he dies and the scene changes, g4 gap = second fall
SEQUENCE = [{"id": "open", "pause": 0.05}] + [{"id": i, "voice": f"voice/{i}.mp3", "gap": GAP[i]} for i in IDS]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

assert [len(cues[c]["pauses"]) for c in IDS] == [0, 0, 1, 0, 0, 2], "pause layout changed"
E = dict(
    mine0=0.35, fall=S1("g2") + 0.05,                         # g2 honey "What could go wrong?" - the last stone breaks right after it
    drain=S1("g2") + 0.75, die=S1("g3"),                      # g3 "Gravel falls. | Inside it, you suffocate."  hearts drain while it is spoken
    scene2=S0("g4") - 0.45, fall2=S1("g4") + 0.1,             # g4 "Dig stairs instead."  - the second try, the second fall right after it
    easy=S0("g5"), prompt=S0("g6"), sub=P("g6", 1, 1),        # g5 honey "Easy."   g6 "Ever been buried in gravel? | Comment yes or no, | and subscribe!"
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)

SFX_LEVEL = 0.5


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


for k in range(3):                                            # pickaxe hits on the last stone (the arm swings up about .26 s into each .42 s cycle)
    sfx(A.sfx_tick(420), E["fall"] - 0.9 + 0.26 + k * 0.42, 0.22)
sfx(A.sfx_pop(220, 90), E["fall"], 0.25)
for k in range(3):                                            # three gravel blocks land in the shaft
    sfx(A.sfx_thud(), E["fall"] + 0.5 + k * 0.07, 0.22)
for k in range(10):                                           # one tick per heart that is lost
    sfx(A.sfx_tick(900), E["drain"] + k * 0.27, 0.1)
horn = A.sfx_fail_horn()[: int(1.25 * A.SR)]; horn = horn * np.linspace(1, 0, len(horn)) ** 0.5     # first three "wahs" only, so it ends before "Dig stairs instead."
sfx(horn, E["die"] + 0.02, 0.18)
sfx(A.sfx_ding(784, 0.8), E["scene2"] + 0.2, 0.2)
for k in range(2):
    sfx(A.sfx_tick(420), E["fall2"] - 0.9 + 0.26 + k * 0.42, 0.22)
sfx(A.sfx_pop(220, 90), E["fall2"], 0.25)
for k in range(2):
    sfx(A.sfx_thud(), E["fall2"] + 0.45 + k * 0.08, 0.2)
sfx(A.sfx_pop(), E["prompt"], 0.25)
sfx(A.sfx_ding(784, 0.8), E["sub"] + 1.1, 0.25)
music = A.music_minecraft(total + 0.6, bpm=100, seed=70)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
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
