"""Episode 38 (comment short): "What's the limits of stacking blocks?" (@ibrahimakhmad-j7o) - timeline + events + sound mix.
Intro = the jingle (A.add_jingle), then the narrator (ElevenLabs spark).

Run:  python3 build_audio.py     (or ./make.sh 38_minecraft_comment-stack-limit from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [{"id": "jingle", "pause": A.JINGLE_END}]
for i in range(1, 6):
    SEQUENCE.append({"id": f"s{i}", "voice": f"voice/s{i}.mp3", "gap": 0.3})
SEQUENCE += [{"id": "s6", "voice": "voice/s6.mp3"}, {"id": "end", "pause": 1.0}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # s1 "A viewer asked: | what is the limit of stacking blocks?"   (comment card)
    card0=A.JINGLE_END + 0.1, card1=S1("s1") + 0.1,
    # s2 "Start at sea level, | y sixty-four."   (HUD shows the top block: Y 64)
    hud=S0("s2"),
    # s3 "Block by block. | Up, | up, | up."   (the pillar grows, time-lapse)
    climb0=S0("s3") - 0.05,
    # s4 "At y three hundred nineteen, | the game says no."   (top block reaches 319, the next block is refused)
    top=P("s4", 0, 0), fail=P("s4", 0, 1),
    # s5 "Height limit for building is three hundred nineteen blocks."   (action bar message)
    msg=S0("s5") - 0.1,
    # s6 "The world is three hundred eighty-four blocks tall. | Follow for more."   (diagram: 319 / 64 / -64, brace 384)
    dia0=S0("s6") - 0.3, l319=S0("s6") + 0.35, l64=S0("s6") + 1.0, l64b=S0("s6") + 1.6, brace=P("s6", 0, 0) - 0.9, follow=P("s6", 0, 1) - 0.05,
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
A.add_jingle(mx)
SFX_LEVEL = 0.5


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_pop(), E["card0"], 0.3)
n = 40                                                                             # time-lapse: a tick-thud for every few blocks, pitch rising with height
for i in range(n):
    t = E["climb0"] + (E["top"] - E["climb0"]) * (i / n)
    sfx(A.sfx_tick(900 + 25 * i), t, 0.14)
sfx(A.sfx_whoosh(1.6, 300, 2500, True), E["climb0"], 0.2)
sfx(A.sfx_fail_horn(), E["fail"], 0.25); sfx(A.sfx_thud(0.25, 150, 70), E["fail"], 0.3)
sfx(A.sfx_pop(), E["msg"], 0.25)
for k in ("l319", "l64", "l64b", "brace"):
    sfx(A.sfx_ding(1046 + 80 * list(("l319", "l64", "l64b", "brace")).index(k), 0.6), E[k], 0.2)
sfx(A.sfx_pop(), E["follow"], 0.3)

music = A.music_minecraft(total + 0.6, bpm=104, seed=38)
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
