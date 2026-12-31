"""Episode 152 (Minecraft stickman, series YOU DECIDE - VOTE payoff): bedrock versus TNT - the option TNT of the comment vote on episode 146 (TNT vs diamond pickaxe).
HELD BACK: publish only if TNT wins the vote on 146 (count the comments at the next daily run, see INTERAKTIV.md); otherwise it follows 158 (diamond pickaxe) one or two days later. Voices: spark, honey.

Facts: bedrock has a blast resistance of 3,600,000 (it is immune to TNT and every other explosion) and cannot be broken in survival mode.
Run:  ./make.sh 152_minecraft_bedrock-tnt   (from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.35},
    {"id": "t0", "voice": "voice/t0.mp3"},
    {"id": "t1", "voice": "voice/t1.mp3", "gap": 0.25},
    {"id": "fuse", "pause": 1.4},
    {"id": "blast", "pause": 0.8},
    {"id": "t2", "voice": "voice/t2.mp3", "gap": 0.1},
    {"id": "t3", "voice": "voice/t3.mp3", "gap": 0.35},
    {"id": "t4", "voice": "voice/t4.mp3", "gap": 0.3},
    {"id": "end", "pause": 2.2},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}

E = dict(pay0=0.1, pay1=en["t0"] - 0.1, place=st["t1"] - 0.1, lit=st["t1"] + 0.35, run0=st["t1"] + 0.5, boom=st["blast"] + 0.05, tip=st["t2"] + 2.0, tip1=en["t3"] - 0.1, card=st["t4"] - 0.05)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.6 * (1.0 if free(t) else 0.3))


sfx(A.sfx_pop(500, 900), E["pay0"] + 0.05, 0.3)
sfx(A.sfx_pop(700, 300), E["place"] + 0.05, 0.3)                        # TNT placed
sfx(A.sfx_hiss(E["boom"] - E["lit"]), E["lit"], 0.25)                   # fuse
sfx(A.sfx_boom(1.8), E["boom"], 0.6)
sfx(A.sfx_pop(500, 900), E["tip"], 0.15)
sfx(A.sfx_pop(500, 900), E["card"] + 0.05, 0.3); sfx(A.sfx_ding(1318, 0.9), E["card"] + 0.2, 0.2)
music = A.music_minecraft(total + 0.6, bpm=114, seed=152)
music *= 0.022 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, 0.8)
raw = mx.render(duck=0.55, duck_sfx=0.8)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
