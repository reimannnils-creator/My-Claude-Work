"""Episode 125 (Minecraft): tier list of the armor S to F (format of episodes 110/120). Java armor points of a full set: netherite 20, diamond 20, iron 15,
chainmail 12, gold 11, leather 7. Like / comment / subscribe pills at the end.
Run:  python3 build_audio.py
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

PTS = {"leather": 7, "gold": 11, "chainmail": 12, "iron": 15, "diamond": 20, "netherite": 20}   # Java armor points of a full set
assert sorted(PTS, key=PTS.get) == ["leather", "gold", "chainmail", "iron", "diamond", "netherite"] or PTS["diamond"] == PTS["netherite"]
SEQ = [{"id": "open", "pause": 0.15}] + [{"id": f"f{i}", "voice": f"voice/f{i}.mp3", "gap": g} for i, g in enumerate([0.3, 0.3, 0.3, 0.3, 0.3, 0.25, 0.9])]
cues, total, clips = A.build_timeline(HERE, SEQ)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
E = dict(S=P("f1", 2, 1), A=P("f2", 1, 1), B=P("f3", 1, 1), C=P("f3", 2, 1) + 0.9, D=en["f3"] - 0.55, speed=st["f4"] + 0.9, F=P("f4", 0, 1), brk=P("f4", 0, 0),
         fav=st["f5"], like=P("f6", 0, 1), cmt=P("f6", 2, 1), sub=st["f6"] + 4.0)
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
music = A.music_minecraft(total + 0.6, bpm=108, seed=125)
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
