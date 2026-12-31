"""Episode 296: New Year countdown. Voice coral."""
import json
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQ = [{"id": "open", "pause": 0.2}, {"id": "u0", "voice": "voice/u0.mp3", "gap": 0.2}]
STEP = 0.78
for k in range(10, 0, -1):
    dur = len(A.decode(HERE / "audio" / "voice" / f"n{k}.mp3")) / A.SR
    SEQ.append({"id": f"n{k}", "voice": f"voice/n{k}.mp3", "gap": STEP - dur})
SEQ += [{"id": "u2", "voice": "voice/u2.mp3", "gap": 0.9}, {"id": "u3", "voice": "voice/u3.mp3", "gap": 1.3}]
cues, total, clips = A.build_timeline(HERE, SEQ)
count = [cues[f"n{k}"]["start"] for k in range(10, 0, -1)]
E = dict(count=count, zero=count[-1] + STEP, wish=cues["u3"]["speech"][0] - 0.1)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sv(t, ev, idx=0, pitch=1.0, gain=1.0):
    mx.add_sfx(A.vanilla(ev, idx, pitch, 1.0, 3.0), t, gain * 0.9)


for i, t in enumerate(count):
    sv(t, "entity.firework_rocket.launch", 0, 1.0 + 0.04 * i, 0.16)
    sv(t + 0.4, "entity.firework_rocket.blast", 0, 0.9 + 0.03 * i, 0.12)
    sv(t, "block.note_block.pling", 0, 0.8 + 0.05 * i, 0.10)
Z = E["zero"]
sv(Z, "entity.player.levelup", 0, 1.0, 0.25)
sv(Z + 0.05, "entity.firework_rocket.large_blast", 0, 1.0, 0.3)
sv(Z + 0.3, "entity.villager.celebrate", 0, 1.1, 0.2)
for i in range(1, 16):
    sv(Z + i * 0.55, "entity.firework_rocket.large_blast" if i % 3 == 0 else "entity.firework_rocket.blast", 0, 0.9 + (i % 4) * 0.08, 0.10)
    if i % 4 == 1:
        sv(Z + i * 0.55 + 0.2, "entity.firework_rocket.twinkle", 0, 1.0, 0.25)
sv(E["wish"] + 1.6, "block.note_block.bell", 0, 1.0, 0.18)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "christmas_morning.mp3"), total + 0.6, start=20)
music *= 0.028 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
mx.masking_report(cues, 0.9)
raw = mx.render(duck=0.55, duck_sfx=0.85)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, audio ok")
