"""Episode 131 (neon style): Why does learning feel slower over time? Skill ~ ln(1 + hours): the first hour adds ln 2 = 0.69, the tenth only ln(11/10) = 0.095;
the curve flattens but a logarithm is unbounded (ln(1 + h) = 2.5 at h = 11.2 and keeps growing). Voice storm, lines c0..c4.
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

assert abs(math.log(2) - 0.693) < 1e-3 and abs(math.log(11) - math.log(10) - 0.0953) < 1e-3 and abs(math.exp(2.5) - 1 - 11.18) < 0.01

TXT = {
    "c0": "Why does learning feel slower over time?",
    "c1": "At the start, every hour of practice adds a lot.",
    "c2": "Later, the same hour adds only a little. The curve flattens.",
    "c3": "But a logarithm never stops rising. It has no ceiling.",
    "c4": "You are not slowing down. Progress just gets harder to see.",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.35, 0.4, 0.4, 0.45, 2.2])]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


E = dict(axes=0.3, curve=cues["c0"]["speech"][0] + 0.8, lot=wp("c1", "a lot"), st1=wp("c1", "every hour"), v1=wp("c1", "adds"),
         later=wp("c2", "Later"), same=wp("c2", "same hour"), st2=wp("c2", "same hour") + 0.1, v2=wp("c2", "only a little"), flat=wp("c2", "flattens"),
         ceil=wp("c3", "never stops") - 0.4, never=wp("c3", "never stops"), noceil=wp("c3", "ceiling"),
         feel=wp("c4", "not slowing"), real=wp("c4", "Progress"), hard=wp("c4", "harder"), cta=cues["c4"]["end"] + 0.5)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.5)
for k in ("axes", "st1", "v1", "st2", "v2", "ceil", "feel", "real"):
    sfx(A.sfx_pop(), E[k], 0.4)
# a rising "draw" tone follows the curve: pitch ~ the curve's height
for k, a, b in (("curve", E["curve"], E["lot"]), ("later", E["later"], E["flat"]), ("never", E["never"], E["noceil"] + 0.2)):
    d = b - a
    mx.add_sfx((A.sine(lambda t, a=a: 330 * (1 + 0.55 * np.log1p(np.minimum(t / d, 1) * 11) / np.log(12)), d + 0.15) * A.adsr(int((d + 0.15) * A.SR), 0.05, 2.0)).astype(np.float32), a, 0.16)
sfx(A.sfx_sparkle(), E["noceil"], 0.45); sfx(A.sfx_ding(1318.5, 1.6), E["hard"], 0.45); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=70, seed=131)
music *= 0.022 / (np.sqrt((music ** 2).mean()) + 1e-9)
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
