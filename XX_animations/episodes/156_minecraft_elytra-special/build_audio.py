"""Episode 156 (Minecraft stickman, series YOU DECIDE - SUB GOAL payoff): the elytra special - he unlocks the wings, jumps off a cliff, glides, a firework rocket boosts him through 5 rings,
then the next sub goal (600) card. HELD BACK: publish only when the channel reaches 550 subscribers (see INTERAKTIV.md); episode 149 announced it. Voices: spark, honey.
Run:  ./make.sh 156_minecraft_elytra-special   (from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "f0": "Five hundred fifty subscribers! The elytra is unlocked.",
    "f1": "Wings! Let's go!",
    "f2": "Jump, spread your wings, and glide. A firework rocket gives you a boost.",
    "f3": "Through the rings! Whoa!",
    "f4": "Thank you for subscribing! The next goal is six hundred.",
}
SEQUENCE = [{"id": "open", "pause": 0.3}, {"id": "f0", "voice": "voice/f0.mp3"}, {"id": "f1", "voice": "voice/f1.mp3", "gap": 0.3}, {"id": "f2", "voice": "voice/f2.mp3", "gap": 0.3},
            {"id": "f3", "voice": "voice/f3.mp3", "gap": 0.25}, {"id": "fly", "pause": 1.5}, {"id": "f4", "voice": "voice/f4.mp3", "gap": 0.3}, {"id": "end", "pause": 2.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


jump = wp("f2", "Jump") + 0.05
rocket = wp("f2", "A firework") - 0.1
E = dict(pay0=0.1, pay1=en["f0"] + 0.15, wingOn=st["f1"] + 0.1, jump=jump, glide=jump + 0.7, rocket=rocket, rings=[round(rocket + 1.0 + i * 0.62, 3) for i in range(5)], card=st["f4"] - 0.1)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.6 * (1.0 if free(t) else 0.3))


sfx(A.sfx_sparkle(), 0.15, 0.35); sfx(A.sfx_ding(1318.5, 1.2), 0.2, 0.3); sfx(A.sfx_xp(), 0.9, 0.2)
sfx(A.sfx_pop(400, 900), E["wingOn"], 0.35); sfx(A.sfx_whoosh(0.5, 400, 2400, rising=True), E["wingOn"] + 0.1, 0.18)
sfx(A.sfx_pop(250, 700), E["jump"], 0.3); sfx(A.sfx_whoosh(1.2, 300, 2600, rising=True), E["jump"] + 0.1, 0.2)
sfx(A.sfx_whoosh(0.9, 500, 3200, rising=True), E["rocket"], 0.3); sfx(A.sfx_boom(), E["rocket"] + 0.05, 0.12)
for i, tp in enumerate(E["rings"]):
    sfx(A.sfx_ding(784 * (1.122 ** i), 0.8), tp, 0.28); sfx(A.sfx_sparkle(), tp + 0.02, 0.2)
sfx(A.sfx_whoosh(0.5, 300, 1800, rising=True), E["card"], 0.15); sfx(A.sfx_ding(988, 1.0), E["card"] + 0.3, 0.28)
music = A.music_minecraft(total + 0.6, bpm=110, seed=156)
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
