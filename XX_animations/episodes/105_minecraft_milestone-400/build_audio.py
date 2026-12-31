"""Episode 105 (Minecraft stickman): milestone short "We hit 400 subscribers" (real count on 28.11.: 413; 337 on 22.11.).

Thank-you short in the spirit of "My first video" (8.7k views), with a reason-based subscribe ask: at 500 he gets a
netherite pickaxe (a promise for a follow-up short, POV series). ~14 s.
Run:  python3 build_audio.py
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQ = [{"id": "open", "pause": 0.15}] + [{"id": f"x{i}", "voice": f"voice/x{i}.mp3", "gap": g} for i, g in enumerate([0.3, 0.4, 0.2, 0.3, 1.2])]
cues, total, clips = A.build_timeline(HERE, SEQ)
st = {k: v["start"] for k, v in cues.items()}
E = dict(fire=st["x0"] + 1.4, count0=st["x1"], goal=st["x2"], pick=st["x3"] + 1.2, sub=st["x4"] + 0.2, done=cues["x4"]["end"] + 0.1)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)
for k in range(4):
    mx.add_sfx(A.sfx_pop(600 + 150 * k, 300), E["fire"] + 0.35 * k, 0.2)
mx.add_sfx(A.sfx_sparkle(), E["goal"], 0.15)
mx.add_sfx(A.sfx_ding(1568, 0.8), E["pick"], 0.15)
mx.add_sfx(A.sfx_tick(2200), E["done"], 0.3)
music = A.music_minecraft(total + 0.6, bpm=120, seed=105)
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
