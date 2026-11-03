"""Episode 39 (comment short): "Add a vid of him playing hockey" (@janetfish552) - timeline + events + sound mix.
Intro = the jingle (A.add_jingle), then the narrator (ElevenLabs spark).

Run:  python3 build_audio.py     (or ./make.sh 39_minecraft_comment-hockey from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [{"id": "jingle", "pause": A.JINGLE_END}]
for i in range(1, 6):
    SEQUENCE.append({"id": f"h{i}", "voice": f"voice/h{i}.mp3", "gap": 0.3})
SEQUENCE += [{"id": "h6", "voice": "voice/h6.mp3"}, {"id": "end", "pause": 1.0}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # h1 "A viewer asked for hockey. | So, | here is hockey."   (comment card; he skates in with the puck)
    card0=A.JINGLE_END + 0.1, card1=P("h1", 0, 0) + 0.2, skate0=S0("h1") + 0.3, skate1=P("h1", 1, 1) + 0.1,
    # h2 "He winds up for a slap shot."   (stick goes back)
    wind=S0("h2"),
    # h3 "The goalie is a creeper. | What could go wrong?"   (a creeper walks in front of the goal)
    cin0=S0("h3"), cin1=P("h3", 0, 0),
    # h4 "The puck hits. | And the goalie hisses."   (slap shot, the puck hits the creeper, it starts to swell)
    shot=S0("h4") - 0.42, hit=S0("h4"), hiss=P("h4", 0, 1) - 0.1,
    # h5 "Goal! | The goalie did not survive."   (boom, the puck flies into the net)
    boom=S0("h5") - 0.05, goal=S0("h5") + 0.3,
    # h6 "Follow for more."
    follow=S0("h6") - 0.05,
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
A.add_jingle(mx)
SFX_LEVEL = 0.5


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_pop(), E["card0"], 0.3)
sfx(A.sfx_whoosh(0.9, 500, 2500, False), E["skate0"], 0.18)                        # skating in
sfx(A.sfx_tick(900), E["wind"] + 0.1, 0.2)
sfx(A.sfx_whoosh(0.4, 400, 3000, True), E["shot"] - 0.08, 0.25); sfx(A.sfx_hit(1.6), E["shot"], 0.5)   # the slap shot
sfx(A.sfx_thud(0.2, 220, 90), E["hit"], 0.4)                                       # puck on the creeper
sfx(A.sfx_hiss(1.4), E["hiss"], 0.3)
sfx(A.sfx_boom(2.0), E["boom"], 0.35)
sfx(A.sfx_sparkle(1318.5, 8, 0.05), E["goal"], 0.3); sfx(A.sfx_xp(), E["goal"] + 0.1, 0.3); sfx(A.sfx_ding(1046.5, 1.0), E["goal"], 0.2)
sfx(A.sfx_pop(), E["follow"], 0.3)

music = A.music_minecraft(total + 0.6, bpm=108, seed=39)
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
