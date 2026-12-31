"""Episode 146 (Minecraft stickman, series YOU DECIDE): "POV: you mine bedrock with a Nokia" - answers the comment wish (Nokia pickaxe), ends with a COMMENT VOTE: TNT or diamond pickaxe.

Fact: in survival, bedrock cannot be broken with any tool. Voices: narrator spark, stickman honey.
Run:  ./make.sh 146_minecraft_bedrock-nokia   (from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {"n4": "What should he try next? Comment TNT or diamond pickaxe. The winner plays next."}
SEQUENCE = [
    {"id": "open", "pause": 0.35},
    {"id": "n0", "voice": "voice/n0.mp3"},
    {"id": "n1", "voice": "voice/n1.mp3", "gap": 0.25},
    {"id": "swing", "pause": 1.5},
    {"id": "n2", "voice": "voice/n2.mp3", "gap": 0.1},
    {"id": "n3", "voice": "voice/n3.mp3", "gap": 0.35},
    {"id": "n4", "voice": "voice/n4.mp3", "gap": 0.3},
    {"id": "end", "pause": 2.2},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


E = dict(hk=st["n0"] + 2.6, sw0=en["n1"] - 0.5, tip=st["n2"] + 1.9, tip1=en["n3"] - 0.1,
         vote=st["n4"] + 0.05, hA=wp("n4", "TNT"), hB=wp("n4", "diamond pickaxe"), foot=wp("n4", "The winner"), end=en["n4"])
# six swings, 0.42 s apart
E["hits"] = [E["sw0"] + 0.25 + i * 0.42 for i in range(6)]
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.6 * (1.0 if free(t) else 0.3))


for i, th in enumerate(E["hits"]):
    sfx(A.sfx_ding(2093 + 120 * (i % 3), 0.18), th, 0.3); sfx(A.sfx_tick(1400), th, 0.25)
sfx(A.sfx_pop(500, 900), E["tip"], 0.3)
sfx(A.sfx_pop(500, 900), E["vote"], 0.35)
sfx(A.sfx_pop(900, 300), E["hA"], 0.3); sfx(A.sfx_pop(900, 300), E["hB"], 0.3)
music = A.music_minecraft(total + 0.6, bpm=114, seed=146)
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
