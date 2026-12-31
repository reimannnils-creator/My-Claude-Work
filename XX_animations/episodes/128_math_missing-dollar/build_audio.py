"""Episode 128 (Math Bites #52): the missing dollar riddle. 3 x $10 = $30; room costs $25, $5 goes back: bellboy keeps $2, each friend gets $1.
Each paid $9 = $27 = $25 + $2; adding the $2 to the $27 is the mistake (25 + 2 + 3 returned = 30). Voice storm, generated at 1.15 then slowed with atempo 0.87.
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert 3 * 9 == 27 == 25 + 2 and 25 + 2 + 3 * 1 == 30 and 27 + 2 == 29

SEQ = [{"id": "open", "pause": 0.15}] + [{"id": f"d{i}", "voice": f"voice/d{i}.mp3", "gap": g} for i, g in enumerate([0.4, 0.4, 0.4, 0.5, 0.5, 1.0])]
cues, total, clips = A.build_timeline(HERE, SEQ)
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
E = dict(f=at("d0", 0.4), p1=at("d0", 3.0), p2=at("d0", 3.35), p3=at("d0", 3.7), cost=at("d1", 2.0), back=at("d1", 4.2), keep=at("d2", 1.0), give=at("d2", 2.8),
         n9=at("d3", 0.3), t27=at("d3", 2.4), add2=at("d3", 4.2), t29=at("d3", 5.8), q=at("d3", 7.0),
         none=at("d4", 0.2), inc=at("d4", 2.0), r25=at("d4", 5.6), r2=at("d4", 7.0), r3=at("d4", 8.2), tot=at("d4", 9.5), cmt=at("d5", 1.6), sub=at("d5", 3.2))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.5)
for k in ("f", "p1", "p2", "p3", "cost", "back", "keep", "give", "n9", "t27", "add2", "none", "r25", "r2", "r3", "inc"):
    sfx(A.sfx_pop(), E[k], 0.4)
sfx(A.sfx_thud(0.3, 150, 60), E["t29"], 0.5); sfx(A.sfx_thud(), E["q"], 0.5); sfx(A.sfx_sparkle(), E["tot"], 0.5)
sfx(A.sfx_pop(), E["cmt"], 0.4); sfx(A.sfx_pop(900, 300), E["sub"], 0.4)
music = A.music_math(total + 0.6, bpm=74, seed=128)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, 0.9)
raw = mx.render(duck=0.5, duck_sfx=0.9)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
