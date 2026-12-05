"""Episode 134 (Minecraft stickman): milestone short "500 subscribers" (real count on 05.12.: 502; 337 on 22.11.).

The promise from episode 105 is kept: at 500 subscribers he gets the netherite pickaxe. Counter 337 -> 502, bar 500/500,
the pickaxe flies into his hand, next goal 600, SUBSCRIBE button press. ~16 s.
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
E = dict(fire=st["x0"] + 1.4, count0=st["x1"], goal=st["x2"], pick=st["x3"] + 0.15, next=st["x4"] + 0.1, sub=st["x4"] + 1.6, done=cues["x4"]["end"] + 0.1)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)
for k in range(5):
    mx.add_sfx(A.sfx_pop(600 + 150 * (k % 4), 300), E["fire"] + 0.35 * k, 0.2)
for k in range(9):
    mx.add_sfx(A.sfx_tick(1500 + 90 * k), E["count0"] + 0.18 * k, 0.08)
mx.add_sfx(A.sfx_sparkle(), E["goal"], 0.15)
mx.add_sfx(A.sfx_ding(1568, 0.8), E["goal"] + 0.55, 0.15)
mx.add_sfx(A.sfx_whoosh(0.5, 400, 2500, rising=True), E["pick"], 0.2)
mx.add_sfx(A.sfx_xp(), E["pick"] + 0.55, 0.3)
mx.add_sfx(A.sfx_ding(2093, 0.7), E["pick"] + 0.6, 0.15)
mx.add_sfx(A.sfx_tick(2200), E["done"], 0.3)
music = A.music_minecraft(total + 0.6, bpm=120, seed=134)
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
