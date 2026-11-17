"""Episode 65 (funny Minecraft short): "Why do creepers explode? Nobody gives them a hug." - stickman hugs a creeper (boom), then a thunderstorm: lightning makes a charged creeper whose explosion is twice as strong (power 6 instead of 3). Voices: sunny (narrator) + honey (stickman).

Run:  python3 build_audio.py     (or ./make.sh 65_minecraft_creeper-hug from XX_animations/)
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

IDS = "e1,e2,e3,e4,e5,e6,e7".split(",")
SEQUENCE = [{"id": "open", "pause": 0.05}]
SEQUENCE += [{"id": i, "voice": f"voice/{i}.mp3", "gap": 0.3} for i in IDS[:-1]]
SEQUENCE += [{"id": IDS[-1], "voice": f"voice/{IDS[-1]}.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

assert [len(cues[c]["pauses"]) for c in ("e1", "e5", "e6", "e7")] == [1, 1, 1, 2], "pause layout changed"
E = dict(
    run=S0("e2"), hug=S1("e2") - 0.45, boom1=S1("e2") + 0.08,                  # e2 honey "Come here, buddy!"   e3 "Aww. That did not go well."
    sad=S0("e4"), storm=S0("e5"), bolt=P("e5", 0, 0) - 0.02, charge=P("e5", 0, 1),   # e4 honey "I regret everything."   e5 "In a thunderstorm it gets worse. | A charged creeper explodes twice as strong."
    hiss2=S1("e5") - 1.0, boom2=S1("e5") + 0.1, noted=S0("e6"),                # e6 honey "Noted. Never hugging again."
    prompt=S0("e7"), sub=P("e7", 0, 1),                                        # e7 "Would you hug a creeper? | Comment yes or no, | and subscribe!"
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)

SFX_LEVEL = 0.5


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_hiss(0.55), E["hug"] + 0.02, 0.22)
sfx(A.sfx_boom(0.5), E["boom1"], 0.3)
sfx(A.sfx_pop(), E["prompt"], 0.25)
sfx(A.sfx_hit(1.6), E["bolt"], 0.15); sfx(A.sfx_boom(0.5), E["bolt"] + 0.05, 0.1)
sfx(A.sfx_hiss(0.9), E["hiss2"], 0.15)
sfx(A.sfx_boom(0.9), E["boom2"], 0.3)
sfx(A.sfx_ding(784, 0.8), E["sub"] + 1.1, 0.25)
music = A.music_minecraft(total + 0.6, bpm=100, seed=65)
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
