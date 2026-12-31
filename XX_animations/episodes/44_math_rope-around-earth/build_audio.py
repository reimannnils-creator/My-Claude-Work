"""Episode 44 (Math Bites #22): "Math! A rope around the Earth, one metre longer" - timeline + events + sound mix. Voice: river (ElevenLabs, speed 0.97).

Run:  python3 build_audio.py     (or ./make.sh 44_math_rope-around-earth from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

GAP = 0.4
SEQUENCE = [{"id": "open", "pause": 0.5}]
for i in range(1, 5):
    SEQUENCE.append({"id": f"r{i}", "voice": f"voice/r{i}.mp3", "gap": GAP})
SEQUENCE += [{"id": "r5", "voice": "voice/r5.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # r1 "Wrap a rope tight around the Earth's equator. | Now make the rope one metre longer."
    rope=0.8, plus=P("r1", 0, 1) + 0.6,
    # r2 "Lift it evenly all the way around. | How high does it float?"
    lift=S0("r2"), howhigh=P("r2", 0, 1),
    # r3 "About sixteen centimetres."
    cm=S0("r3"),
    # r4 "The radius grows by one metre divided by two pi. | For every circle, whatever its size."
    f1=S0("r4") + 0.2, f2=S0("r4") + 1.3, f3=S0("r4") + 2.4, every=P("r4", 0, 1),
    # r5 "A basketball gets exactly the same gap. | Follow for more."
    ball=S0("r5") - 0.1, earth=S0("r5") + 1.4, follow=P("r5", 1, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
sfx(A.sfx_pop(600, 250), E["rope"], 0.3); sfx(A.sfx_pop(700, 280), E["plus"], 0.35)
sfx(A.sfx_whoosh(0.8, 300, 1800, True), E["lift"] + 0.1, 0.2); sfx(A.sfx_pop(500, 900), E["howhigh"], 0.25)
sfx(A.sfx_ding(1318.5, 1.2), E["cm"] + 0.1, 0.5)
for k in ("f1", "f2", "f3"):
    sfx(A.sfx_pop(700, 280), E[k], 0.28)
sfx(A.sfx_ding(1175, 0.8), E["every"], 0.3)
sfx(A.sfx_pop(600, 250), E["ball"], 0.3); sfx(A.sfx_pop(600, 250), E["earth"], 0.3)
sfx(A.sfx_pop(), E["follow"], 0.4)

music = A.music_math(total + 0.6, bpm=58, seed=44)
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
