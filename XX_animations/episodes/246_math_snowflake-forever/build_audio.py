"""Episode 246 (clean look): Koch snowflake - infinite edge, fits inside a circle. Voice sage."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "x0": "This snowflake never stops growing. Every step adds tiny triangles, and the edge gets one third longer.",
    "x1": "After infinite steps the edge is infinitely long, but the snowflake still fits inside a circle! Comment if your brain just broke!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.6, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)

def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])

S = {k: cues[k]["speech"][0] for k in TXT}
S = {k: cues[k]["speech"][0] for k in TXT}
E = dict(a=wp("x0", "snowflake"), b=wp("x0", "Every step"), c=wp("x0", "one third longer"), q=wp("x1", "After infinite"), z=wp("x1", "inside a circle"), cta=wp("x1", "Comment"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)

def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)

sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
for i, k in enumerate(("a", "b", "c")): sfx(A.sfx_pop(600 + 70 * i, 200), E[k], 0.28)
sfx(A.sfx_whoosh(0.4, 500, 1800, rising=True), E["q"] - 0.1, 0.15); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_file(str(HERE.parent.parent / 'assets' / 'music' / 'christmas_bells.mp3'), total + 0.6, start=12)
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
