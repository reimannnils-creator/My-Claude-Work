"""Episode 37 (comment short): "Elytra, can you animate it?" (@ibrahimakhmad-j7o) - timeline + events + sound mix.
Intro = the jingle (A.add_jingle), then the narrator (ElevenLabs spark).

Run:  python3 build_audio.py     (or ./make.sh 37_minecraft_comment-elytra from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [{"id": "jingle", "pause": A.JINGLE_END}]
for i in range(1, 6):
    SEQUENCE.append({"id": f"e{i}", "voice": f"voice/e{i}.mp3", "gap": 0.3})
SEQUENCE += [{"id": "e6", "voice": "voice/e6.mp3"}, {"id": "end", "pause": 1.0}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # e1 "A viewer asked: | Elytra, can you animate it? Sure."   (comment card, he stands on a 255-block tower: Y 319)
    card0=A.JINGLE_END + 0.1, card1=S1("e1") + 0.1,
    # e2 "Jump from the height limit."   (he steps off and falls)
    jump=S0("e2") - 0.02,
    # e3 "Open the elytra at the last second."   (wings open about 40 blocks above the ground, he levels out)
    open=S0("e3") + 1.15,
    # e4 "Firework boost!"
    boost0=S0("e4") - 0.05, boost1=S1("e4") + 0.5,
    # e5 "Perfect flight. | Now, | the landing."   (a stone wall is ahead)
    # e6 "He experienced kinetic energy. | Follow for more."
    crash=S0("e6") + 0.12, follow=P("e6", 0, 1) - 0.1,
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
A.add_jingle(mx)
SFX_LEVEL = 0.5


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_pop(), E["card0"], 0.3)
sfx(A.sfx_whoosh(1.9, 300, 3500, True), E["jump"] + 0.1, 0.3)                      # falling
sfx(A.sfx_pop(500, 1100), E["open"], 0.45); sfx(A.sfx_whoosh(0.5, 900, 4200, False), E["open"] + 0.05, 0.3)   # the wings open
sfx(A.sfx_whoosh(1.0, 600, 5000, True), E["boost0"] + 0.05, 0.35); sfx(A.sfx_sparkle(1568.0, 8, 0.06), E["boost0"] + 0.1, 0.25)
sfx(A.sfx_thud(0.5, 120, 40), E["crash"], 0.9); sfx(A.sfx_break(), E["crash"] + 0.02, 0.5)
sfx(A.sfx_pop(), E["follow"], 0.3)

music = A.music_minecraft(total + 0.6, bpm=104, seed=37)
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
