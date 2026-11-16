"""Episode 53 (comment short): "Make him kill a zombie with a gun" (@janetpalma6048) - Minecraft has no guns, so: crossbow. Jingle intro, voices sunny (narrator) + honey (stickman).

Run:  python3 build_audio.py     (or ./make.sh 53_minecraft_comment-crossbow from XX_animations/)
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

IDS = "g1,g2,g3,g4,g5".split(",")
SEQUENCE = [{"id": "jingle", "pause": A.JINGLE_END}]
SEQUENCE += [{"id": i, "voice": f"voice/{i}.mp3", "gap": 0.45} for i in IDS[:-1]]
SEQUENCE += [{"id": IDS[-1], "voice": f"voice/{IDS[-1]}.mp3"}, {"id": "end", "pause": 1.0}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

assert [len(cues[c]["pauses"]) for c in ("g1", "g3", "g5")] == [1, 2, 2], "pause layout changed"
E = dict(
    card0=A.JINGLE_END + 0.1, card1=S1("g1") + 0.1,
    zin0=S0("g2") - 0.3, zin1=S0("g3") + 0.5,                                 # g2 "But Minecraft has no guns."  (a zombie walks in)
    xb=P("g3", 0, 0) - 0.15, load0=P("g3", 0, 1), load1=P("g3", 0, 1) + 0.6, aim=P("g3", 1, 1),   # g3 "It has a crossbow. | Load it, | aim, and fire."
    s1=S1("g4") + 0.1, s2=S1("g4") + 1.1, s3=S0("g5") + 0.9,                 # g4 "Take this!"  three bolts, one zombie
    down=P("g5", 0, 0) + 0.02, follow=P("g5", 1, 1),                                  # g5 "Three bolts later, the zombie is down. | No gun needed. | Follow for more!"
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
A.add_jingle(mx)
SFX_LEVEL = 0.5


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_pop(), E["card0"], 0.3)
for k in range(5):                                                                 # zombie footsteps, only between spoken words
    ft = E["zin0"] + k * (E["zin1"] - E["zin0"]) / 5
    if not any(c["speech"][0] - 0.1 < ft < c["speech"][1] + 0.1 for c in cues.values() if c.get("speech")):
        sfx(A.sfx_thud(0.25, 90, 40), ft, 0.2)
sfx(A.sfx_pop(500, 800), E["xb"], 0.25)
sfx(A.sfx_tick(600), E["load0"] + 0.15, 0.3); sfx(A.sfx_tick(900), E["load1"] - 0.05, 0.4)
for k in ("s1", "s2", "s3"):
    sfx(A.sfx_whoosh(0.2, 3000, 900, True), E[k], 0.2); sfx(A.sfx_hit(1.0), E[k] + 0.17, 0.35)
sfx(A.sfx_tick(600), E["s1"] + 0.55, 0.25); sfx(A.sfx_tick(900), E["s1"] + 0.95, 0.3)
sfx(A.sfx_pop(220, 90), E["s3"] + 0.4, 0.3)
sfx(A.sfx_ding(1046.5, 0.8), E["down"], 0.25)
sfx(A.sfx_pop(), E["follow"], 0.3)
music = A.music_minecraft(total + 0.6, bpm=100, seed=53)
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
