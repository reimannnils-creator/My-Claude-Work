"""Episode 154 (Minecraft stickman, series YOU DECIDE - LIKE = LIFE): the like goal of 148 was reached - time unfreezes, he places the water just in time and splashes down.
Belongs to episode 148 (water bucket fall, like goal 25). Only ONE of 154 / 155 is published, decided by the real like count of 148 at scheduling time (see INTERAKTIV.md).
Voices: spark (narrator), honey (stickman).   Run:  ./make.sh 154_minecraft_water-bucket-survive   (from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "s0": "You reached the goal! So time starts again, and he can land in the water.",
    "s1": "Now! Water bucket, go!",
    "s2": "Splash! No damage at all, because water cancels the fall. Thank you for the likes!",
}
SEQUENCE = [{"id": "open", "pause": 0.25}, {"id": "s0", "voice": "voice/s0.mp3"}, {"id": "s1", "voice": "voice/s1.mp3", "gap": 0.7}, {"id": "s2", "voice": "voice/s2.mp3", "gap": 0.45}, {"id": "end", "pause": 2.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}
go = st["s1"] + 0.05
E = dict(mode="survive", go=go, place=go + 0.42, land=go + 1.0, pay0=0.1, pay1=en["s0"] + 0.15, paySub="HE LANDS IN WATER",
         caps=[{"cue": k, "text": v} for k, v in TXT.items()], say=[["s1", ["Now!", "Water bucket!"]]])
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.6 * (1.0 if free(t) else 0.3))


for k in range(4):                                                       # heartbeat while time is frozen
    sfx(A.sfx_thud(0.25, 90, 45), E["go"] - 1.5 + k * 0.5, 0.2)
sfx(A.sfx_ding(784, 1.0), 0.15, 0.3)
sfx(A.sfx_whoosh(1.0, 300, 3000, rising=False), E["go"], 0.2)
sfx(A.sfx_pop(500, 900), E["place"], 0.35); sfx(A.sfx_hiss(0.6), E["place"] + 0.05, 0.2)
sfx(A.sfx_pop(900, 250), E["land"], 0.4); sfx(A.sfx_whoosh(0.5, 900, 5200, rising=False), E["land"], 0.2)
sfx(A.sfx_sparkle(), E["land"] + 0.15, 0.35); sfx(A.sfx_ding(1318.5, 1.2), E["land"] + 0.2, 0.3)
for i in range(10):
    sfx(A.sfx_tick(1500 + 60 * i), E["land"] + 0.6 + i * 0.05, 0.1)
music = A.music_minecraft(total + 0.6, bpm=100, seed=154)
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
