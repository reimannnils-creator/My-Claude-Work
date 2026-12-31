"""Episode 49 (Math Bites #24): "Math! You were right: 9 tetrated to 9" (answer to the comments under episode 34) - timeline + events + sound mix.
Voice: river (ElevenLabs, speed 0.97).

Run:  python3 build_audio.py     (or ./make.sh 49_math_tetration from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

GAP = 0.45
SEQUENCE = [{"id": "open", "pause": 0.5}]
for i in range(1, 6):
    SEQUENCE.append({"id": f"t{i}", "voice": f"voice/t{i}.mp3", "gap": GAP})
SEQUENCE += [{"id": "t6", "voice": "voice/t6.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # t1 "In my last video, | nine to the nine to the nine was the biggest number with three nines."
    last=P("t1", 0, 1),
    # t2 "But you wrote in the comments: | nine tetrated to nine. | You are right. | It is far bigger."
    c1=S0("t2") + 0.3, c2=P("t2", 0, 1), c3=P("t2", 1, 1) - 0.1, right=P("t2", 1, 1) + 0.1,
    # t3 "Tetration is a power tower. | Nine double arrow two is nine to the nine. | Nine double arrow three is nine to the nine to the nine."
    tdef=S0("t3") + 0.2, r2=P("t3", 0, 1), r3=P("t3", 1, 1),
    # t4 "Nine double arrow four is so big, | that even the number of its digits has three hundred sixty-nine million digits."
    r4=S0("t4") + 0.1, dd=P("t4", 0, 1),
    # t5 "Nine double arrow nine is a tower of nine nines. | And nine triple arrow three is a tower of nines that is nine double arrow nine high."
    tower0=S0("t5") + 0.2, tower1=P("t5", 1, 0), tri=P("t5", 1, 1),
    # t6 "Thanks for the comments. | Follow for more."
    thanks=S0("t6"), follow=P("t6", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_ding(784, 1.4), 0.1, 0.8)                                                # hook
sfx(A.sfx_pop(600, 250), E["last"], 0.3)
for k in ("c1", "c2", "c3"):
    sfx(A.sfx_pop(700, 280), E[k], 0.25)
sfx(A.sfx_ding(1318.5, 1.0), E["right"], 0.4)
for k in ("tdef", "r2", "r3", "r4", "dd"):
    sfx(A.sfx_pop(650, 260), E[k], 0.25)
for i in range(9):                                                                 # the tower grows, nine nines
    sfx(A.sfx_tick(1000 + 110 * i), E["tower0"] + (E["tower1"] - E["tower0"]) * i / 9, 0.18)
sfx(A.sfx_whoosh(1.2, 300, 3000, True), E["tri"], 0.2)
sfx(A.sfx_ding(1175, 0.9), E["thanks"], 0.3)
sfx(A.sfx_pop(), E["follow"], 0.4)

music = A.music_math(total + 0.6, bpm=58, seed=49)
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
