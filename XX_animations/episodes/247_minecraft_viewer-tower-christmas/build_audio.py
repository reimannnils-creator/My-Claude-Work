"""Episode 247: viewer tower, Christmas edition. 90 new subscribers = 90 snow blocks mined, the Christmas tree appears. Voice spark."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {"u0": "Every new subscriber mines one block of snow!", "u1": "Ninety new subscribers! Ninety blocks!", "u2": "Follow and comment to be in the next tower."}
SEQ = [{"id": "open", "pause": 0.35}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.35, 4.3, 2.2])]
cues, total, clips = A.build_timeline(HERE, SEQ)
S = {k: cues[k]["speech"] for k in TXT}
start = S["u1"][0] - 0.25
E = dict(start=start, end=start + 5.6, reveal=start + 5.75, thanks=S["u2"][0] - 0.15)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sv(t, ev, idx=0, pitch=1.0, gain=1.0):
    mx.add_sfx(A.vanilla(ev, idx, pitch, 1.0, 3.0), t, gain * 0.9)


def sf(t, x, gain=1.0):
    mx.add_sfx(x, t, gain * 0.5)


for i, dt in enumerate((0.1, 0.33, 0.56, 0.8)):
    sv(dt, "block.snow.step", i, 1.0, 0.55)
for k, i in enumerate(range(0, 90, 3)):
    sv(E["start"] + (E["end"] - E["start"]) * i / 90, "block.snow.break", k, 0.9 + 0.3 * (k % 4) / 3, 0.6)
sv(E["reveal"], "entity.player.levelup", 0, 1.0, 0.8)
sv(E["reveal"] + 0.05, "block.note_block.bell", 0, 1.0, 0.9)
sv(E["reveal"] + 0.2, "entity.villager.celebrate", 0, 1.1, 0.7)
sv(E["reveal"] + 0.4, "entity.firework_rocket.blast", 0, 1.0, 0.6)
sv(E["reveal"] + 1.0, "entity.firework_rocket.large_blast", 0, 1.0, 0.5)
sv(E["reveal"] + 1.5, "entity.firework_rocket.twinkle", 0, 1.0, 0.5)
sf(E["thanks"], A.sfx_pop(900, 300), 0.6)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "christmas_bells.mp3"), total + 0.6, start=10)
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
