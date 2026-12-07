"""Episode 158 (Minecraft stickman, series YOU DECIDE - VOTE payoff): bedrock versus a diamond pickaxe - the option DIAMOND PICKAXE of the comment vote on episode 146 (TNT vs diamond pickaxe).
HELD BACK: publish only if the DIAMOND PICKAXE wins the vote on 146 (count the comments at the next daily run, see INTERAKTIV.md); otherwise it follows 152 (TNT) one or two days later. Voices: spark, honey.

Facts: bedrock cannot be broken in survival mode with any tool (hardness -1), diamond pickaxe mining speed is 8.
Run:  ./make.sh 158_minecraft_bedrock-diamond-pickaxe   (from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.35},
    {"id": "d0", "voice": "voice/d0.mp3"},
    {"id": "d1", "voice": "voice/d1.mp3", "gap": 0.25},
    {"id": "swing", "pause": 1.5},
    {"id": "d2", "voice": "voice/d2.mp3", "gap": 0.1},
    {"id": "d3", "voice": "voice/d3.mp3", "gap": 0.35},
    {"id": "d4", "voice": "voice/d4.mp3", "gap": 0.3},
    {"id": "end", "pause": 2.2},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}

E = dict(pay0=0.1, pay1=en["d0"] - 0.1, sw0=en["d1"] - 0.5, tip=st["d2"] + 1.5, tip1=en["d3"] - 0.1, card=st["d4"] - 0.05)
E["hits"] = [E["sw0"] + 0.25 + i * 0.42 for i in range(6)]          # six swings, 0.42 s apart
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.6 * (1.0 if free(t) else 0.3))


sfx(A.sfx_pop(500, 900), E["pay0"] + 0.05, 0.3)
for i, th in enumerate(E["hits"]):
    sfx(A.sfx_ding(2093 + 120 * (i % 3), 0.18), th, 0.3); sfx(A.sfx_tick(1400), th, 0.25)
sfx(A.sfx_pop(500, 900), E["tip"], 0.15)
sfx(A.sfx_pop(500, 900), E["card"] + 0.05, 0.3); sfx(A.sfx_ding(1318, 0.9), E["card"] + 0.2, 0.2)
music = A.music_minecraft(total + 0.6, bpm=114, seed=158)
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
