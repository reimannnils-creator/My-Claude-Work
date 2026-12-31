"""Episode 51 (Math Bites #26): "Math! 1 = 2? Find the mistake" - the classic fake proof that divides by a - b = 0.
Voice: river (ElevenLabs, speed 0.97).

Run:  python3 build_audio.py     (or ./make.sh 51_math_one-equals-two from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

IDS = "a1,a2,a3,a4,a5,a6".split(",")
SEQUENCE = [{"id": "open", "pause": 0.4}] + [{"id": i, "voice": f"voice/{i}.mp3", "gap": 0.5} for i in IDS[:-1]]
SEQUENCE += [{"id": IDS[-1], "voice": f"voice/{IDS[-1]}.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731
assert [len(cues[c]["pauses"]) for c in ("a1", "a2", "a4", "a5", "a6")] == [1, 2, 1, 1, 3], "pause layout changed"
E = dict(
    q=S0("a1") + 0.1, find=P("a1", 0, 1),                    # "Here is a proof that one equals two. | Find the mistake."
    l1=S0("a2"), l2=P("a2", 1, 1),                           # "Let a equal b. | Multiply both sides by a: | a squared equals a b."
    l3=S0("a3") + 0.2,                                       # "Subtract b squared on both sides."
    l4=S0("a4"), l5=P("a4", 0, 1),                           # "Factor both sides. | Then divide by a minus b."
    l6=S0("a5"), l7=P("a5", 0, 1) + 0.6,                     # "Since a equals b, two b equals b. | So two equals one?"
    bad=S0("a6"), zero=P("a6", 0, 1), never=P("a6", 1, 1), follow=P("a6", 2, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
for k in ("l1", "l2", "l3", "l4", "l5", "l6"):
    sfx(A.sfx_pop(650, 260), E[k], 0.25)
sfx(A.sfx_ding(523.3, 1.0), E["l7"], 0.35)
sfx(A.sfx_thud(0.3, 140, 50), E["bad"], 0.4)
sfx(A.sfx_ding(1318.5, 1.0), E["never"], 0.3)
sfx(A.sfx_pop(), E["follow"], 0.4)
music = A.music_math(total + 0.6, bpm=60, seed=51)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
DUCK_SFX = 0.9
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, DUCK_SFX)
raw = mx.render(duck=0.5, duck_sfx=DUCK_SFX)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
