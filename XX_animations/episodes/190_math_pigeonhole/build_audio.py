"""Episode 190 (clean look): pigeonhole, 13 people share a birth month; question: socks of 5 colors, how many for a pair (6). ElevenLabs voice, lines g0..g2."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "g0": "Thirteen people. Two share a birth month. Always!",
    "g1": "Only twelve months!",
    "g2": "Five sock colors: how many socks make a pair? Comment your number!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.5, 0.7, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)

def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])

S = {k: cues[k]["speech"][0] for k in TXT}
E = dict(ppl=S["g0"], months=S["g1"], last=S["g1"]+0.85, sock=S["g2"], cta=wp("g2", "Comment"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)

def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)

sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
for i in range(13):
    sfx(A.sfx_pop(500 + 30 * i, 150), E["ppl"] + 0.15 + 0.17 * i, 0.12)
sfx(A.sfx_whoosh(0.5, 400, 1800, rising=True), E["months"] - 0.05, 0.18)
sfx(A.sfx_sparkle(), E["last"], 0.4)
sfx(A.sfx_pop(), E["sock"], 0.25); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=72, seed=190)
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
