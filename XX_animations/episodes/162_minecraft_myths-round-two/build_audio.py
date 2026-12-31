"""Episode 162 (Minecraft stickman): "True or false? Minecraft myths" - new quiz format, four myths, TRUE/FALSE stamps. Voice: spark.

Facts: cats scare creepers (true); water cannot be placed in the Nether, it evaporates (false); piglins stay neutral while you wear any gold armor piece (true);
beds explode in the Nether (false that they are safe).
Run:  python3 build_audio.py     (or ./make.sh 162_minecraft_myths-round-two from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "f0": "Minecraft myths, round two. True or false?",
    "f1": "Lightning turns a pig into a zombified piglin. True!",
    "f2": "Cows give more milk if you feed them wheat. False! Wheat only breeds them.",
    "f3": "Gold tools mine faster than diamond tools. True! But they break fast.",
    "f4": "You need a diamond pickaxe to mine iron. False! Stone is enough.",
    "f5": "How many did you get right? Comment your score!",
}
SEQUENCE = [{"id": "open", "pause": 0.2}]
for k, g in zip(TXT, [0.45, 0.5, 0.5, 0.5, 0.5, 0.0]):
    SEQUENCE.append({"id": k, "voice": f"voice/{k}.mp3", "gap": g} if g else {"id": k, "voice": f"voice/{k}.mp3"})
SEQUENCE += [{"id": "end", "pause": 1.6}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


E = dict(r1=wp("f1", "True") - 0.05, r2=wp("f2", "False") - 0.05, r3=wp("f3", "True") - 0.05, r4=wp("f4", "False") - 0.05,
         x2=wp("f2", "Wheat only"), x4=wp("f4", "Stone is"), cmt=S0("f5") + 1.3)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.3):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.6 * (1.0 if free(t) else 0.3))


for k in ("f1", "f2", "f3", "f4"):
    sfx(A.sfx_whoosh(0.3, 600, 2400, rising=True), S0(k) - 0.05, 0.3)
    for j in range(3):                                       # ticking clock while he thinks
        sfx(A.sfx_tick(1500), S0(k) + 0.5 + 0.45 * j, 0.15)
for key, ok in (("r1", True), ("r2", False), ("r3", True), ("r4", False)):
    sfx(A.sfx_thud(), E[key], 0.3)
    if ok:
        sfx(A.sfx_ding(1568, 0.9), E[key] + 0.05, 0.18); sfx(A.sfx_xp(), E[key] + 0.2, 0.18)
    else:
        sfx(A.sfx_fail_horn(), E[key] + 0.05, 0.25)
sfx(A.sfx_pop(500, 150), E["x2"], 0.2)
sfx(A.sfx_break(), E["x4"] + 0.05, 0.4)
sfx(A.sfx_whoosh(0.3, 600, 2400, rising=True), S0("f0") - 0.0, 0.2)
sfx(A.sfx_pop(), E["cmt"], 0.35)
music = A.music_minecraft(total + 0.6, bpm=116, seed=162)
music *= 0.022 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, 0.8)
raw = mx.render(duck=0.55, duck_sfx=0.8)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
