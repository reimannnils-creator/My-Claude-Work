"""Episode 110 (Minecraft): tier list of the pickaxes S to F (new format). Durability (Java): wood 59, stone 131, iron 250,
diamond 1561, netherite 2031, gold 32; mining speed: gold 12 is the fastest. Like / comment / subscribe pills at the end.
Run:  python3 build_audio.py
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

DUR = {"wood": 59, "stone": 131, "iron": 250, "diamond": 1561, "netherite": 2031, "gold": 32}
assert max(DUR, key=DUR.get) == "netherite" and min(DUR, key=DUR.get) == "gold"
SEQ = [{"id": "open", "pause": 0.15}] + [{"id": f"p{i}", "voice": f"voice/p{i}.mp3", "gap": g} for i, g in enumerate([0.3, 0.3, 0.3, 0.3, 0.3, 0.25, 0.9])]
cues, total, clips = A.build_timeline(HERE, SEQ)
st = {k: v["start"] for k, v in cues.items()}
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
E = dict(S=st["p1"] + 0.55, A=st["p2"] + 0.7, B=st["p3"] + 0.65, C=P("p3", 2, 1) + 0.25, D=P("p3", 2, 1) + 0.95, speed=st["p4"] + 0.1, F=st["p4"] + 1.6, brk=P("p4", 0, 0),
         fav=st["p5"], like=P("p6", 0, 1), cmt=P("p6", 2, 1), sub=st["p6"] + 4.0)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    on_voice = any(c["speech"][0] - 0.1 < t < c["speech"][1] + 0.1 for c in cues.values() if "speech" in c)
    mx.add_sfx(x, t, g * 0.5 * (0.3 if on_voice else 1.0))


sfx(A.sfx_ding(784, 0.8), 0.05, 0.4)
for k, f in zip("SABCD", [1568, 1318.5, 1046.5, 880, 740]):
    sfx(A.sfx_pop(500, 900), E[k], 0.4); sfx(A.sfx_ding(f, 0.5), E[k] + 0.05, 0.25)
sfx(A.sfx_whoosh(0.6, 400, 3000), E["speed"], 0.35); sfx(A.sfx_pop(), E["F"], 0.4)
sfx(A.sfx_break(), E["brk"], 0.6); sfx(A.sfx_fail_horn(), E["brk"] + 0.2, 0.25)
sfx(A.sfx_pop(500, 900), E["like"], 0.3); sfx(A.sfx_pop(), E["cmt"], 0.3); sfx(A.sfx_pop(900, 300), E["sub"], 0.3)
music = A.music_minecraft(total + 0.6, bpm=108, seed=110)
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
