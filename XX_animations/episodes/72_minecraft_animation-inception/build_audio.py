"""Episode 72 (comment short): "Animate an animation, which animated an animation, which animated an animator, which animated a video." - a viewer's idea. Recursive zoom through four monitor levels
(each monitor shows the same studio with the stickman, one level deeper), the deepest level is "this video", then the camera zooms back out to the first frame (the end equals the start: a loop).
Voices: sunny (narrator) + honey (stickman).

Run:  python3 build_audio.py     (or ./make.sh 72_minecraft_animation-inception from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [{"id": "open", "pause": 0.05}, {"id": "c1", "voice": "voice/c1.mp3", "gap": 0.35}, {"id": "c2", "voice": "voice/c2.mp3", "gap": 0.35}, {"id": "c3", "voice": "voice/c3.mp3", "gap": 1.0}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

assert [len(cues[c]["pauses"]) for c in ("c1", "c2", "c3")] == [3, 1, 0], "pause layout changed"
# c1 "A viewer asked: | animate an animation, | which animated an animation, | which animated an animator, which animated a video."  (the last comma has no detectable pause: 24 of 43 letters)
l1, l2, l3 = P("c1", 0, 1), P("c1", 1, 1), P("c1", 2, 1)
l4 = l3 + 0.56 * (S1("c1") - l3)
E = dict(
    l1=l1, l2=l2, l3=l3, l4=l4,                                           # the four lines of the request appear, each followed by a zoom one level deeper
    z1=l1 + 0.1, z2=l2 + 0.1, z3=l3 + 0.1, z4=l4 + 0.1,
    wow=S0("c2"), out0=S0("c3") + 0.3, out1=S0("c3") + 2.3,               # c2 honey "Wait. Is that this video?!"   c3 "Send me your weirdest idea in the comments, | and subscribe!" - zoom back out
    prompt=S0("c3") + 0.1, sub=S0("c3") + 2.0,
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)

SFX_LEVEL = 0.5


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


for k, key in enumerate(("z1", "z2", "z3", "z4")):
    sfx(A.sfx_pop(520 + 110 * k, 230), E[key], 0.13)                      # one tonal pop per level
sfx(A.sfx_sparkle(1318.5, 5, 0.06), E["wow"] + 1.2, 0.2)
sfx(A.sfx_ding(1318.5, 1.0), E["out1"], 0.18)
sfx(A.sfx_pop(), E["prompt"], 0.22)
sfx(A.sfx_ding(784, 0.8), E["sub"] + 1.1, 0.22)
music = A.music_minecraft(total + 0.6, bpm=100, seed=72)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
DUCK_SFX = 0.8
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, DUCK_SFX)
raw = mx.render(duck=0.55, duck_sfx=DUCK_SFX)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
