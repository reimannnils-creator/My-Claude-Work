"""Episode 149 (Minecraft stickman, series YOU DECIDE - SUB GOAL): "This is an elytra" - the stickman wants the wings, they are locked until 550 subscribers.
The elytra special (156) is already produced and is published as soon as the goal is reached (see INTERAKTIV.md). Voices: spark (narrator) and honey (stickman).
Run:  ./make.sh 149_minecraft_elytra-sub-goal   (from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "e0": "This is an elytra. Wings for Minecraft.",
    "e1": "I want them! I want them now!",
    "e2": "But they are locked. At five hundred fifty subscribers, the elytra special unlocks. Subscribe, and he flies!",
}
SEQUENCE = [{"id": "open", "pause": 0.35}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.0, 0.3, 0.45])] + [{"id": "end", "pause": 2.0}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


E = dict(wing=wp("e0", "elytra") - 0.1, j1=wp("e1", "I want them!") + 0.05, j2=wp("e1", "now") - 0.2, lock=wp("e2", "locked") - 0.35, card=wp("e2", "At five") - 0.1, btn=wp("e2", "Subscribe") - 0.05)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.6 * (1.0 if free(t) else 0.3))


sfx(A.sfx_pop(400, 900), E["wing"], 0.35); sfx(A.sfx_sparkle(), E["wing"] + 0.05, 0.3); sfx(A.sfx_ding(1568, 0.9), E["wing"] + 0.1, 0.25)
for tj in (E["j1"], E["j2"]):
    sfx(A.sfx_pop(250, 700), tj, 0.3); sfx(A.sfx_thud(0.25, 140, 70), tj + 0.62, 0.25)
sfx(A.sfx_thud(0.4, 160, 60), E["lock"] + 0.1, 0.4); sfx(A.sfx_tick(500), E["lock"] + 0.2, 0.3)
sfx(A.sfx_whoosh(0.5, 300, 1800, rising=True), E["card"] - 0.1, 0.2); sfx(A.sfx_ding(988, 1.0), E["card"] + 0.3, 0.3)
sfx(A.sfx_pop(), E["btn"], 0.35); sfx(A.sfx_sparkle(), E["btn"] + 0.05, 0.3); sfx(A.sfx_ding(1318.5, 1.0), E["btn"] + 0.1, 0.3)
music = A.music_minecraft(total + 0.6, bpm=100, seed=149)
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
