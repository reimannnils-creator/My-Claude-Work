"""Episode 138 (Minecraft stickman): "POV: you mine bedrock in creative mode" (part 2 of 124).

Fact: in creative mode every block, bedrock included, breaks instantly; but creative mode never drops blocks. LIKE gag in the middle (a bedrock block falls on his head
and stays in his hands), comment question at the end.
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {"k3": "In creative, bedrock breaks instantly. But creative never drops blocks."}
SEQUENCE = [
    {"id": "k0", "voice": "voice/k0.mp3", "gap": 0.5},
    {"id": "k1", "voice": "voice/k1.mp3"},
    {"id": "mine1", "pause": 0.5},
    {"id": "k2", "voice": "voice/k2.mp3", "gap": 0.2},
    {"id": "k3", "voice": "voice/k3.mp3", "gap": 0.2},
    {"id": "k4", "voice": "voice/k4.mp3"},
    {"id": "drop", "pause": 0.7},
    {"id": "k5", "voice": "voice/k5.mp3"},
    {"id": "mine2", "pause": 1.1},
    {"id": "k6", "voice": "voice/k6.mp3"},
    {"id": "end", "pause": 0.8},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


E = dict(m1a=st["k1"] + 0.5, break1=st["k1"] + 0.8, s2a=st["k1"] + 0.95, s2b=st["k1"] + 1.2, hk=st["k1"], clock=999.0, wood=999.0,
         rule=st["k3"] + 0.1, wx0=wp("k3", "breaks instantly"), wx=wp("k3", "never drops"),
         likein=st["k4"] + 0.2, click=en["k4"] - 0.15, fall=st["drop"] + 0.05, bonk=st["drop"] + 0.6,
         grab=st["mine2"] + 0.1, cmt=st["k6"] + 0.2, sub=st["k6"] + 2.4)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.6 * (1.0 if free(t) else 0.3))


sfx(A.sfx_tick(800), E["m1a"] + 0.05, 0.3); sfx(A.sfx_tick(900), E["m1a"] + 0.2, 0.3)
sfx(A.sfx_break(), E["break1"], 0.6); sfx(A.sfx_tick(1000), E["s2a"] + 0.05, 0.3); sfx(A.sfx_break(), E["s2b"], 0.5)
sfx(A.sfx_pop(500, 900), E["likein"], 0.3); sfx(A.sfx_tick(2200), E["click"], 0.5)
sfx(A.sfx_whoosh(0.5, 2500, 400, rising=False), E["fall"], 0.35); sfx(A.sfx_hit(1.4), E["bonk"], 0.6)
sfx(A.sfx_xp(), E["grab"], 0.45)
sfx(A.sfx_pop(), E["cmt"], 0.35); sfx(A.sfx_pop(900, 300), E["sub"], 0.35)
music = A.music_minecraft(total + 0.6, bpm=114, seed=138)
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
