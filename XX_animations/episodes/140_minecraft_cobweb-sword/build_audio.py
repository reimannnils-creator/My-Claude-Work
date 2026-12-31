"""Episode 140 (Minecraft stickman): "POV: you got an iron pickaxe... and try obsidian" (sequel to 99).

Fact: obsidian only drops when mined with a diamond or netherite pickaxe (diamond: 9.4 s without enchantments); with
iron it takes far longer and drops nothing. Subscribe-gag in the middle (a diamond pickaxe falls on his head),
comment question + subscribe at the end (owner, 26.11.: every video today asks for a subscription).
Run:  python3 build_audio.py
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.15},
    {"id": "k0", "voice": "voice/k0.mp3", "gap": 0.6},
    {"id": "k1", "voice": "voice/k1.mp3"},
    {"id": "mine1", "pause": 0.9},
    {"id": "k2", "voice": "voice/k2.mp3", "gap": 0.2},
    {"id": "k3", "voice": "voice/k3.mp3", "gap": 0.2},
    {"id": "k4", "voice": "voice/k4.mp3"},
    {"id": "drop", "pause": 0.7},
    {"id": "k5", "voice": "voice/k5.mp3"},
    {"id": "mine2", "pause": 1.2},
    {"id": "k6", "voice": "voice/k6.mp3"},
    {"id": "end", "pause": 0.8},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
E = dict(m1a=st["k0"] + 0.4, break1=en["mine1"] - 0.05, clock=st["k1"], wood=st["k2"] + 0.1, rule=st["k3"] + 0.1, wx=st["k3"] + 1.9,
         likein=st["k4"] + 0.2, click=en["k4"] - 0.15, fall=st["drop"] + 0.05, bonk=st["drop"] + 0.6,
         m2a=st["mine2"] + 0.05, break2=st["mine2"] + 0.6, grab=st["mine2"] + 1.05, cmt=st["k6"] + 0.2, sub=st["k6"] + 2.4)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.6 * (1.0 if free(t) else 0.3))


for k in range(14):
    sfx(A.sfx_tick(800), E["m1a"] + (E["break1"] - E["m1a"]) * k / 14, 0.3)
sfx(A.sfx_break(), E["break1"], 0.6)
sfx(A.sfx_fail_horn(), E["break1"] + 0.25, 0.25)
sfx(A.sfx_pop(500, 900), E["likein"], 0.3); sfx(A.sfx_tick(2200), E["click"], 0.5)
sfx(A.sfx_whoosh(0.5, 2500, 400, rising=False), E["fall"], 0.35); sfx(A.sfx_hit(1.4), E["bonk"], 0.6)
for k in range(3):
    sfx(A.sfx_tick(1200), E["m2a"] + 0.18 * k, 0.35)
sfx(A.sfx_break(), E["break2"], 0.5); sfx(A.sfx_xp(), E["grab"], 0.45)
sfx(A.sfx_pop(), E["cmt"], 0.35); sfx(A.sfx_pop(900, 300), E["sub"], 0.35)
music = A.music_minecraft(total + 0.6, bpm=114, seed=140)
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
