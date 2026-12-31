"""Episode 36 (comment short): "How much hunger and saturation does food give?" - timeline + events + sound mix.
Intro = the jingle (A.add_jingle), then the narrator (ElevenLabs spark) and one card per food item.

Run:  python3 build_audio.py     (or ./make.sh 36_minecraft_comment-food-saturation from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [{"id": "jingle", "pause": A.JINGLE_END}]
for i in range(1, 6):
    SEQUENCE.append({"id": f"f{i}", "voice": f"voice/f{i}.mp3", "gap": 0.3})
SEQUENCE += [{"id": "f6", "voice": "voice/f6.mp3"}, {"id": "end", "pause": 1.0}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

ids = ["f2", "f3", "f4", "f5", "f6"]
E = dict(
    # f1 "A viewer asked: | how much hunger and saturation does food give?"  (comment card on screen)
    card0=A.JINGLE_END + 0.1, card1=S1("f1") + 0.2,
    # fN "<Food>. | <n> drumsticks, | <x> saturation."   (card, then it is eaten + the hunger bar fills, then the saturation bar)
    show=[S0(c) - 0.05 for c in ids], eat=[P(c, 0, 1) - 0.1 for c in ids], fill=[P(c, 0, 1) + 0.25 for c in ids], sat=[P(c, 1, 1) for c in ids],
    follow=P("f6", 1, 1) - 0.1,
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
A.add_jingle(mx)
SFX_LEVEL = 0.5


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_pop(), E["card0"], 0.3)
for i in range(5):
    sfx(A.sfx_pop(700, 300), E["show"][i], 0.25)
    for b in range(3):                                                             # three bites
        sfx(A.sfx_hit(1.4 + 0.1 * b), E["eat"][i] + 0.2 + b * 0.13, 0.12)
    for j in range(5):                                                             # drumsticks fill (tick per icon, up to five)
        sfx(A.sfx_tick(1300 + 90 * j), E["fill"][i] + j * 0.11, 0.15)
    sfx(A.sfx_ding(1175 + 60 * i, 0.7), E["sat"][i] + 0.05, 0.22)
sfx(A.sfx_pop(), E["follow"], 0.3)

music = A.music_minecraft(total + 0.6, bpm=104, seed=36)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0, mutes=[(0, A.JINGLE_END, 0.3)])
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
