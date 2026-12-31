"""Episode 195 (clean look): Gauss sum 1..100 = 101 x 50 = 5050; question 1..200 (20100). ElevenLabs g0,g1."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "g0": "Add one to one hundred. Pair the ends: one hundred one, fifty times!",
    "g1": "What is one to two hundred? Comment your answer!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.6, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)

def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])

S = {k: cues[k]["speech"][0] for k in TXT}
E = dict(sum=S["g0"], pair=wp("g0", "Pair"), r101=wp("g0", "one hundred one"), fifty=wp("g0", "fifty"), q=S["g1"], cta=wp("g1", "Comment"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)

def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)

sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
sfx(A.sfx_pop(600, 200), E["sum"], 0.25); sfx(A.sfx_whoosh(0.4, 500, 1800, rising=True), E["pair"] - 0.1, 0.15)
for i in range(3): sfx(A.sfx_pop(650 + 80 * i, 200), E["pair"] + 0.25 + 0.3 * i, 0.22)
sfx(A.sfx_pop(900, 300), E["fifty"], 0.3); sfx(A.sfx_sparkle(), E["fifty"] + 0.5, 0.35)
sfx(A.sfx_whoosh(0.4, 500, 1800, rising=True), E["q"] - 0.1, 0.15); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_math(total + 0.6, bpm=72, seed=195)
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
