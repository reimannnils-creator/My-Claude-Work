"""Episode 213 (clean look): Twelve Days of Christmas gifts per day 1,3,6,10..; total 364; question day twelve (78). Claude Hub storm c0,c1."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "c0": "Twelve days of Christmas. Gifts per day: one, three, six, ten, and so on.",
    "c1": "Three hundred sixty-four gifts! How many on day twelve? Comment your number!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.6, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)

def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])

S = {k: cues[k]["speech"][0] for k in TXT}
S = {k: cues[k]["speech"][0] for k in TXT}
E = dict(d1=wp("c0", "one"), d2=wp("c0", "three"), d3=wp("c0", "six"), d4=wp("c0", "ten"), more=wp("c0", "and so on"), tot=S["c1"], q=wp("c1", "How many"), cta=wp("c1", "Comment"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)

def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)

sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
for i, k in enumerate(("d1", "d2", "d3", "d4")): sfx(A.sfx_pop(600 + 70 * i, 200), E[k], 0.28)
sfx(A.sfx_pop(900, 300), E["tot"], 0.35); sfx(A.sfx_sparkle(), E["tot"] + 0.3, 0.35)
sfx(A.sfx_whoosh(0.4, 500, 1800, rising=True), E["q"] - 0.1, 0.15); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=72, seed=213)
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
