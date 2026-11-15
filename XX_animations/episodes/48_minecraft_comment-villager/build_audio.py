"""Episode 48 (comment short): "Never hit villagers" (comment by @Th3R3a1RAN40M under "Never dig straight up") - timeline + events + sound mix.
Intro = the jingle (A.add_jingle); voices ElevenLabs sunny (narrator) + honey (stickman), as in the channel's most watched shorts.

Run:  python3 build_audio.py     (or ./make.sh 48_minecraft_comment-villager from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [{"id": "jingle", "pause": A.JINGLE_END}]
for i in range(1, 6):
    SEQUENCE.append({"id": f"v{i}", "voice": f"voice/v{i}.mp3", "gap": 0.45})
SEQUENCE += [{"id": "v6", "voice": "voice/v6.mp3"}, {"id": "end", "pause": 1.0}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # v1 "A viewer asked for a video about never hitting villagers."   (comment card)
    card0=A.JINGLE_END + 0.1, card1=S1("v1") + 0.1,
    # v2 "Take that!"   (he punches the villager)
    punch=S0("v2") + 0.2,
    # v3 "The villager is not happy. | But someone else saw it."   (angry particles; the iron golem walks in)
    golem0=P("v3", 0, 1), golem1=S0("v4") - 0.1,
    # v4 "Uh oh."   v5 "One swing from the iron golem, and he flies straight up."
    swing=S0("v5") + 0.35,
    # v6 "Never hit villagers. | Follow for more!"   (the golem gives the villager a poppy)
    poppy=S0("v6"), follow=P("v6", 0, 1),
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
A.add_jingle(mx)
SFX_LEVEL = 0.5


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_pop(), E["card0"], 0.3)
sfx(A.sfx_hit(1.0), E["punch"], 0.6)
sfx(A.sfx_pop(180, 120), E["punch"] + 0.35, 0.25)                                 # villager "hrmm"
for k in range(5):                                                                 # golem footsteps, only between spoken words
    ft = E["golem0"] + k * (E["golem1"] - E["golem0"]) / 5
    if not any(c["speech"][0] - 0.1 < ft < c["speech"][1] + 0.1 for c in cues.values() if c.get("speech")):
        sfx(A.sfx_thud(0.25, 90, 40), ft, 0.25)
sfx(A.sfx_thud(0.4, 120, 40), E["swing"], 0.6); sfx(A.sfx_whoosh(1.2, 400, 4000, True), E["swing"] + 0.05, 0.35)
sfx(A.sfx_sparkle(1318.5, 6, 0.06), E["poppy"] + 0.3, 0.25)
sfx(A.sfx_pop(), E["follow"], 0.3)

music = A.music_minecraft(total + 0.6, bpm=100, seed=48)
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
