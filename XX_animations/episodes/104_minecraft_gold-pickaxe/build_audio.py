"""Episode 104 (Minecraft stickman): "POV: you think the gold pickaxe is the best" (POV series after 99 and 103).

Facts (Java): the golden pickaxe has the highest mining speed of all pickaxes, but only wood-level harvesting
(iron ore drops nothing, it needs a stone pickaxe or better) and a durability of 32. Like-gag in the middle,
comment question at the end (no subscribe ask in this one: asks vary, see RULES.md).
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
    {"id": "g0", "voice": "voice/g0.mp3"},
    {"id": "g1", "voice": "voice/g1.mp3"},
    {"id": "mine", "pause": 0.8},
    {"id": "g2", "voice": "voice/g2.mp3", "gap": 0.2},
    {"id": "g3", "voice": "voice/g3.mp3", "gap": 0.2},
    {"id": "g4", "voice": "voice/g4.mp3"},
    {"id": "snap", "pause": 0.6},
    {"id": "g5", "voice": "voice/g5.mp3", "gap": 0.2},
    {"id": "g6", "voice": "voice/g6.mp3"},
    {"id": "end", "pause": 0.8},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
E = dict(s0=st["g0"] + 0.5, sbreak=st["g0"] + 0.85, i0=P("g1", 0, 1), ibreak=en["mine"] - 0.05,
         rule=st["g3"] + 0.1, sx=P("g3", 0, 1), likein=st["g4"] + 0.2, click=en["g4"] - 0.15, snap=st["snap"] + 0.25,
         n32=st["g6"] + 0.1, cmt=P("g6", 0, 1))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.6 * (1.0 if free(t) else 0.3))


for k in range(3):
    sfx(A.sfx_tick(1500), E["s0"] + 0.1 * k, 0.35)
sfx(A.sfx_break(), E["sbreak"], 0.45)
for k in range(5):
    sfx(A.sfx_tick(1300), E["i0"] + (E["ibreak"] - E["i0"]) * k / 5, 0.35)
sfx(A.sfx_break(), E["ibreak"], 0.5); sfx(A.sfx_fail_horn(), E["ibreak"] + 0.2, 0.25)
sfx(A.sfx_pop(500, 900), E["likein"], 0.3); sfx(A.sfx_tick(2200), E["click"], 0.5)
sfx(A.sfx_break(), E["snap"], 0.6); sfx(A.sfx_thud(0.3, 150, 60), E["snap"] + 0.05, 0.4)
sfx(A.sfx_ding(659, 0.6), E["n32"], 0.3); sfx(A.sfx_pop(), E["cmt"], 0.35)
music = A.music_minecraft(total + 0.6, bpm=116, seed=104)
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
