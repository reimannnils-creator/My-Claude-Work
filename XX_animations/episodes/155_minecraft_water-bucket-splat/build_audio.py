"""Episode 155 (Minecraft stickman, series YOU DECIDE - LIKE = LIFE): the like goal of 148 was missed - time unfreezes, no water, splat (death screen).
Belongs to episode 148 (water bucket fall, like goal 25). Only ONE of 154 / 155 is published, decided by the real like count of 148 at scheduling time (see INTERAKTIV.md).
Voices: spark (narrator), honey (stickman).   Run:  ./make.sh 155_minecraft_water-bucket-splat   (from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "p0": "The goal was missed. So time starts again, with no water.",
    "p1": "Oh no. I waited too long!",
    "p2": "Splat. Next time, hit the like goal, and he lives!",
}
SEQUENCE = [{"id": "open", "pause": 0.25}, {"id": "p0", "voice": "voice/p0.mp3"}, {"id": "p1", "voice": "voice/p1.mp3", "gap": 0.7}, {"id": "p2", "voice": "voice/p2.mp3", "gap": 0.5}, {"id": "end", "pause": 2.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}
go = st["p1"] + 0.05
E = dict(mode="splat", go=go, land=go + 0.95, dead=go + 1.45, pay0=0.1, pay1=en["p0"] + 0.15, paySub="HE LANDS WITHOUT WATER",
         caps=[{"cue": k, "text": v} for k, v in TXT.items()], say=[["p1", ["Oh no!"]]])
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.6 * (1.0 if free(t) else 0.3))


for k in range(4):
    sfx(A.sfx_thud(0.25, 90, 45), E["go"] - 1.5 + k * 0.5, 0.2)
sfx(A.sfx_tick(300), 0.15, 0.3)
sfx(A.sfx_whoosh(0.95, 300, 3000, rising=False), E["go"], 0.2)
sfx(A.sfx_thud(0.5, 140, 50), E["land"], 0.35); sfx(A.sfx_hit(0.7), E["land"], 0.25); sfx(A.sfx_hit(0.55), E["land"] + 0.05, 0.2)
sfx(A.sfx_fail_horn(), E["dead"], 0.3)
music = A.music_minecraft(total + 0.6, bpm=100, seed=155)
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
