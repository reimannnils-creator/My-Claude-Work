"""Episode 11 (Minecraft stickman): "Never sleep in the Nether" - timeline + events + sound mix.

Stickman walks into the Nether with a bed, places it, says good night, falls asleep... BOOM.

Run:  python3 build_audio.py     (or ./make.sh 11_minecraft_nether-bed from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [
    {"id": "open", "pause": 0.4},
    {"id": "n1", "voice": "voice/n1.mp3", "gap": 0.15},
    {"id": "place", "pause": 1.3},
    {"id": "b1", "voice": "voice/b1.mp3"},
    {"id": "zzz", "pause": 1.5},
    {"id": "boom", "pause": 2.1},
    {"id": "n2", "voice": "voice/n2.mp3", "gap": 1.0},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
sp = {k: v["speech"][0] for k, v in cues.items() if "speech" in v}

E = dict(
    walk0=0.2, arrive=cues["n1"]["end"] - 0.1,
    place=st["place"] + 0.3,
    step_on=st["b1"] + 0.3, turn=st["b1"] + 0.62,                 # hop onto the bed during "Long day.", turn round in the pause
    fall_a=st["b1"] + 1.95, land=st["b1"] + 2.5,                  # falls back onto the pillow, lands right after "Good night!"
    zzz=st["zzz"], click=st["boom"] - 0.18, boom=st["boom"],
    tooltip=st["n2"], follow=cues["n2"]["pauses"][0][1] if cues["n2"]["pauses"] else sp["n2"] + 1.6,
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


t = E["walk0"] + 0.2                                              # footsteps while walking in
while t < E["arrive"]:
    sfx(A.sfx_thud(0.1, 150, 80), t, 0.25)
    t += 0.34
sfx(A.sfx_hit(1.0), E["place"], 0.6)                              # placing the bed
sfx(A.sfx_pop(500, 220), E["place"] + 0.05, 0.5)
sfx(A.sfx_thud(0.12, 150, 80), E["step_on"] + 0.4, 0.35)          # lands on the mattress (inside the pause)
sfx(A.sfx_thud(0.3, 110, 50), E["land"], 0.7)                     # falls onto the bed
sfx(A.sfx_pop(260, 140), E["land"] + 0.03, 0.4)                   # bed springs
for i, f in enumerate([392.0, 329.6, 261.6]):                     # sleepy lullaby while he snores
    sfx(A.sfx_ding(f, 0.9), E["zzz"] + 0.1 + 0.4 * i, 0.5)
sfx(A.sfx_tick(520), E["click"], 0.9)                             # ominous click, then silence
sfx(A.sfx_boom(2.3), E["boom"], 1.0)
rng = np.random.default_rng(31)
for i in range(7):                                                # falling debris
    sfx(A.sfx_hit(0.8 + 0.1 * (i % 3)), E["boom"] + 0.55 + i * 0.12 + rng.uniform(0, 0.05), 0.35)
sfx(A.sfx_pop(900, 350), E["tooltip"], 0.5)
sfx(A.sfx_pop(), E["follow"], 0.35)

music = A.music_minecraft(total + 0.6, bpm=84, seed=11)
music *= 0.022 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0, mutes=[(st["zzz"] + 0.4, st["n2"] - 0.1, 0.4)])    # the music drops out before the bang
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
