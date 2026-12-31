"""Episode 280: tower, 2,200 subscribers, 100 ice blocks. Voice coral."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {"u0": "For every new subscriber, I mine one block!", "u1": "One hundred new subscribers since yesterday! Two thousand two hundred! Thank you!", "u2": "Rashzain asks: me? Yes, you! You're in the tower! Comment, and you're next!"}
SEQ = [{"id": "open", "pause": 0.35}, {"id": "u0", "voice": "voice/u0.mp3", "gap": 0.15}, {"id": "mine", "pause": 4.3}, {"id": "u1", "voice": "voice/u1.mp3", "gap": 0.35}, {"id": "u2", "voice": "voice/u2.mp3", "gap": 2.2}]
cues, total, clips = A.build_timeline(HERE, SEQ)
S = {k: cues[k]["speech"] for k in TXT}
start = S["u0"][1] + 0.1
E = dict(start=start, end=start + 4.0, reveal=start + 4.15, thanks=S["u2"][0] - 0.15)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sv(t, ev, idx=0, pitch=1.0, gain=1.0):
    mx.add_sfx(A.vanilla(ev, idx, pitch, 1.0, 3.0), t, gain * 0.9)


def sf(t, x, gain=1.0):
    mx.add_sfx(x, t, gain * 0.5)


for i, dt in enumerate((0.1, 0.33, 0.56, 0.8)):
    sv(dt, "block.snow.step", i, 1.0, 0.55)
for k, i in enumerate(range(0, 100, 2)):
    sv(E["start"] + (E["end"] - E["start"]) * i / 100, "block.glass.break", k, 0.9 + 0.3 * (k % 4) / 3, 0.45)
sv(E["reveal"], "entity.player.levelup", 0, 1.0, 0.4)
sv(E["reveal"] + 0.05, "block.note_block.bell", 0, 1.0, 0.45)
sv(E["reveal"] + 0.2, "entity.villager.celebrate", 0, 1.1, 0.3)
sv(E["reveal"] + 0.4, "entity.firework_rocket.blast", 0, 1.0, 0.28)
sv(E["reveal"] + 1.0, "entity.firework_rocket.large_blast", 0, 1.0, 0.24)
sv(E["reveal"] + 1.5, "entity.firework_rocket.twinkle", 0, 1.0, 0.5)
sf(E["thanks"], A.sfx_pop(900, 300), 0.6)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "christmas_morning.mp3"), total + 0.6, start=2)
music *= 0.026 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
mx.masking_report(cues, 0.9)
raw = mx.render(duck=0.55, duck_sfx=0.9)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, audio ok")
