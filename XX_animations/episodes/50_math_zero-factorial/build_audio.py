"""Episode 50 (Math Bites #25): "Math! Why is 0! = 1?" - timeline + events + sound mix.
Three reasons: walking down (n! / n = (n-1)!), counting arrangements (one way to arrange nothing), the empty product.
Voice: river (ElevenLabs, speed 0.97).

Run:  python3 build_audio.py     (or ./make.sh 50_math_zero-factorial from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [{"id": "open", "pause": 0.4}]
for i in range(1, 5):
    SEQUENCE.append({"id": f"z{i}", "voice": f"voice/z{i}.mp3", "gap": 0.5})
SEQUENCE += [{"id": "z5", "voice": "voice/z5.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731
assert len(cues["z2"]["pauses"]) == 11 and len(cues["z3"]["pauses"]) == 4 and len(cues["z4"]["pauses"]) == 2, "pause layout changed"

E = dict(
    # z1 "Why is zero factorial equal to one? | Here are three ways to see it."
    q=S0("z1") + 0.1, three=P("z1", 0, 1),
    # z2 "First: | walk | down. | Four factorial is twenty-four. | Divide by four: | six. | Divide by three: | two. Divide by two: | one. |
    #     Divide by one: | still one. | That is zero factorial."
    first=S0("z2"), r4=P("z2", 2, 1), d4=P("z2", 3, 1), r3=P("z2", 4, 1), d3=P("z2", 5, 1), r2=P("z2", 6, 1), d2=P("z2", 6, 1) + 0.5,
    r1=P("z2", 7, 1), d1=P("z2", 8, 1), r0=P("z2", 9, 1), zero=P("z2", 10, 1),
    # z3 "Second: | counting. | Three things can be lined up in six ways. | Zero things can be lined up in exactly one way: | the empty line."
    second=S0("z3"), abc=P("z3", 1, 1), none=P("z3", 2, 1), empty=P("z3", 3, 1),
    # z4 "Third: | multiplying nothing gives one, just like adding nothing gives zero. | It is the number that changes nothing."
    third=S0("z4"), prod=P("z4", 0, 1), sum=(P("z4", 0, 1) + P("z4", 1, 0)) / 2 + 0.2, keep=P("z4", 1, 1),
    # z5 "So zero factorial is one. | Follow for more."
    final=S0("z5"), follow=P("z5", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
for k in ("three", "first", "second", "third"):
    sfx(A.sfx_pop(650, 260), E[k], 0.3)
for k in ("r4", "r3", "r2", "r1", "r0"):
    sfx(A.sfx_tick(1100), E[k], 0.3)
sfx(A.sfx_ding(1318.5, 1.0), E["zero"], 0.4)
for i in range(6):
    sfx(A.sfx_tick(900 + 120 * i), E["abc"] + 0.3 + i * 0.3, 0.18)
sfx(A.sfx_ding(1046.5, 0.8), E["empty"], 0.35)
sfx(A.sfx_pop(600, 250), E["prod"], 0.25); sfx(A.sfx_pop(600, 250), E["sum"], 0.25)
sfx(A.sfx_ding(1318.5, 1.0), E["final"], 0.4)
sfx(A.sfx_pop(), E["follow"], 0.4)

music = A.music_math(total + 0.6, bpm=60, seed=50)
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
