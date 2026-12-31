"""Episode 189 (Minecraft stickman): viewer tower, mode subs. ElevenLabs voice u0..u2."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "u0": "Viewer tower! Every new subscriber mines one block.",
    "u1": "Seventy new subscribers. Seventy blocks mined!",
    "u2": "Follow and comment to be in the next tower.",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.5, 0.5, 2.2])]
cues, total, clips = A.build_timeline(HERE, SEQ)

def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])

S = {k: cues[k]["speech"][0] for k in TXT}
S1 = {k: cues[k]["speech"][1] for k in TXT}
E = dict(build=S["u0"] + 0.1, count=S["u1"] + 0.15, countEnd=S1["u1"] - 0.1, thanks=S["u2"], cta=S["u2"] + 1.0)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)

def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)

sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
sfx(A.sfx_whoosh(0.5, 400, 1800, rising=True), E["build"], 0.18)
N = 70 if "subs" == "subs" else 56
for i in range(N):
    sfx(A.sfx_break() if "subs" == "subs" else A.sfx_pop(500 + 6 * i, 120), E["count"] + (E["countEnd"] - E["count"]) * i / N, 0.10)
for k in range(1, N // 10 + 1):
    sfx(A.sfx_sparkle(), E["count"] + (E["countEnd"] - E["count"]) * k * 10 / N, 0.12)
sfx(A.sfx_pop(), E["thanks"], 0.25); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_minecraft(total + 0.6, bpm=114, seed=189)
music *= 0.022 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
mx.masking_report(cues, 0.9)
raw = mx.render(duck=0.5, duck_sfx=0.9)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
