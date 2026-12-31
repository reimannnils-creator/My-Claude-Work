"""Episode 69 (Minecraft tip + joke): "Where do you find netherite?" - dig at Y 16 in the Nether (Minecraft Wiki: most ancient debris on average at Y 16), one ingot = 4 debris,
a full set of tools and armor = 10 ingots = 40 debris, so he blows up a bed (ancient debris is immune to explosions). Voices: sunny (narrator) + honey (stickman).

Run:  python3 build_audio.py     (or ./make.sh 69_minecraft_ancient-debris from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

IDS = "e1,e2,e3,e4,e5,e6,e7".split(",")
GAP = {"e1": 0.25, "e2": 0.3, "e3": 0.3, "e4": 1.0, "e5": 0.25, "e6": 0.3, "e7": 1.2}      # e4 gap = room for the bed explosion
SEQUENCE = [{"id": "open", "pause": 0.05}] + [{"id": i, "voice": f"voice/{i}.mp3", "gap": GAP[i]} for i in IDS]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

assert [len(cues[c]["pauses"]) for c in ("e1", "e2", "e3", "e4", "e5", "e6", "e7")] == [1, 0, 1, 2, 0, 0, 2], "pause layout changed"
E = dict(
    y16=P("e1", 0, 1) + 0.3,                                  # e1 "Where do you find netherite? | Dig at Y sixteen, in the Nether."   -> the Y 16 bar lights up on "Y sixteen"
    mine0=S0("e2") - 1.3, found=S0("e2") - 0.05,              # e2 honey "Found one!"
    recipe=S0("e3") - 0.05, r4=S0("e3") + 0.8, r10=P("e3", 0, 1) + 0.45, r40=S1("e3") + 0.12,   # e3 "One ingot needs four ancient debris. | A full set needs ten ingots."
    shock=S0("e4"), back0=P("e4", 0, 1), bed=P("e4", 1, 1), boom=S1("e4") + 0.35,                 # e4 honey "Forty?! | Okay. | Beds."
    count9=S1("e4") + 0.6, immune=S0("e5"), togo=S0("e6"),    # e5 "Ancient debris is immune to explosions."   e6 honey "Only thirty-one more."
    prompt=S0("e7"), sub=P("e7", 1, 1),                       # e7 "How many have you found? | Comment your number, | and subscribe!"
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)

SFX_LEVEL = 0.5


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


for k in range(3):                                            # pickaxe hits on the wall (the arm swings down about .26 s into each .42 s cycle)
    sfx(A.sfx_tick(420), E["mine0"] + 0.26 + k * 0.42, 0.22)
sfx(A.sfx_pop(), E["found"], 0.25)
sfx(A.sfx_sparkle(1318.5, 5, 0.06), E["found"] + 0.55, 0.18)
sfx(A.sfx_pop(), E["r4"], 0.2); sfx(A.sfx_pop(), E["r10"], 0.2)
sfx(A.sfx_ding(784, 0.8), E["r40"], 0.25)
sfx(A.sfx_thud(), E["bed"] + 0.25, 0.2)
sfx(A.sfx_hit(1.6), E["boom"], 0.18); sfx(A.sfx_boom(0.5), E["boom"] + 0.04, 0.3)
sfx(A.sfx_xp(), E["count9"], 0.2)
sfx(A.sfx_pop(), E["prompt"], 0.25)
sfx(A.sfx_ding(784, 0.8), E["sub"] + 1.1, 0.25)
music = A.music_minecraft(total + 0.6, bpm=100, seed=69)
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
