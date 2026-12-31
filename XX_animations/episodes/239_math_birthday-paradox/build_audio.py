"""Episode 239 (clean look): birthday paradox 23 people 50%, 57 people 99%. Hub shimmer x0,x1."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "x0": "Birthday paradox: in a room of just twenty-three people, it is fifty-fifty that two share a birthday!",
    "x1": "With fifty-seven people it is ninety-nine percent. Do you know someone with your birthday? Comment!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.6, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)

def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])

S = {k: cues[k]["speech"][0] for k in TXT}
S = {k: cues[k]["speech"][0] for k in TXT}
E = dict(a=wp("x0", "twenty-three"), b=wp("x0", "fifty-fifty"), c=wp("x1", "ninety-nine"), q=wp("x1", "With fifty-seven"), cta=wp("x1", "Comment"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)

def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)

sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
for i, k in enumerate(("a", "b", "c")): sfx(A.sfx_pop(600 + 70 * i, 200), E[k], 0.28)
sfx(A.sfx_whoosh(0.4, 500, 1800, rising=True), E["q"] - 0.1, 0.15); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_file(str(HERE.parent.parent / 'assets' / 'music' / 'comedy_bounce.mp3'), total + 0.6, start=15)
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
