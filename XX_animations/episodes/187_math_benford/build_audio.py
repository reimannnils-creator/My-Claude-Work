"""Episode 187 (clean look): Benford's law, first digits; one is first (30 percent); question: second most common (2). ElevenLabs voice, lines b0..b2."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "b0": "Which digit do numbers start with most often?",
    "b1": "It is one! About thirty percent.",
    "b2": "Second most common? Comment your digit!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.5, 0.6, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)

def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])

S = {k: cues[k]["speech"][0] for k in TXT}
E = dict(q=S["b0"], bars=S["b1"], one=wp("b1", "It is one"), pct=wp("b1", "About"), sec=S["b2"], cta=wp("b2", "Comment"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)

def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)

sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
sfx(A.sfx_whoosh(0.5, 400, 1800, rising=True), E["bars"] - 0.05, 0.18)
for i in range(9):
    sfx(A.sfx_pop(500 + 50 * i, 150), E["bars"] + 0.1 + 0.12 * i, 0.15)
sfx(A.sfx_sparkle(), E["one"] + 0.4, 0.35)
sfx(A.sfx_pop(), E["sec"], 0.25); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=72, seed=187)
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
