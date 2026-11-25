"""Episode 98 (Minecraft stickman): "Never sleep in the End" - sequel to the Nether-bed hit (episode 11, 2.8k views).

Beds explode when used in the Nether AND in the End; End islands float over the void. The ending asks for likes
(= part 3) and subscriptions with a reason (the new channel rule, no mention of how the video is made).
Run:  python3 build_audio.py
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.2},
    {"id": "b0", "voice": "voice/b0.mp3", "gap": 0.15},
    {"id": "b1", "voice": "voice/b1.mp3"},
    {"id": "sleep", "pause": 2.0},                     # he lies down, zzz ... BOOM
    {"id": "b2", "voice": "voice/b2.mp3", "gap": 0.1},
    {"id": "b3", "voice": "voice/b3.mp3", "gap": 0.1},
    {"id": "b4", "voice": "voice/b4.mp3", "gap": 0.4},
    {"id": "b5", "voice": "voice/b5.mp3"},
    {"id": "end", "pause": 1.0},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
E = dict(walk0=0.3, place=st["b1"] + 0.4, lie=st["b1"] + 1.3, boom=st["sleep"] + 0.6, fly1=st["b4"] + 0.2,
         like=st["b5"] + 1.0, sub=P("b5", 0, 1) + 1.0)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.6 * (1.0 if free(t) else 0.3))


sfx(A.sfx_pop(500, 300), E["place"], 0.4)
sfx(A.sfx_boom(1.2), E["boom"], 0.7)
sfx(A.sfx_whoosh(1.2, 2500, 200, rising=False), E["fly1"], 0.35)
sfx(A.sfx_pop(), E["like"], 0.4); sfx(A.sfx_pop(900, 300), E["sub"], 0.4)
music = A.music_minecraft(total + 0.6, bpm=90, seed=98)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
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
