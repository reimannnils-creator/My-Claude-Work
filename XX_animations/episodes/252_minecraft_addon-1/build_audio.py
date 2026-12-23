"""Episode 252: viewer add-on, part 1. Times of the effects match scene.js."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQ = [{"id": "s1", "pause": 4.1}, {"id": "s2", "pause": 5.4}, {"id": "s3", "pause": 5.0}, {"id": "s4", "pause": 5.8}, {"id": "s5", "pause": 6.0},
       {"id": "a0", "voice": "voice/title.mp3", "over": "s1", "offset": 0.0},
       {"id": "vfirst", "voice": "voice/first.mp3", "over": "s2", "offset": 1.6},
       {"id": "vplace", "voice": "voice/place.mp3", "over": "s4", "offset": 0.25},
       {"id": "vnext", "voice": "voice/next.mp3", "over": "s5", "offset": 0.45}]
cues, total, clips = A.build_timeline(HERE, SEQ)
A.write_timeline(HERE, cues, total, {})
mx = A.Mixer(total)
mx.add_voice(clips)


def sv(cue, dt, ev, idx=0, pitch=1.0, gain=1.0):
    mx.add_sfx(A.vanilla(ev, idx, pitch, 1.0, 3.0), cues[cue]["start"] + dt, gain * 0.9)


def sf(cue, dt, x, gain=1.0):
    mx.add_sfx(x, cues[cue]["start"] + dt, gain * 0.5)


rng = np.random.default_rng(11)
# 1: the cubes drop in one by one
sf("s1", 0.0, A.sfx_whoosh(0.4, 300, 2600, rising=True), 0.6)
for i in range(11):
    t = 0.25 + i * 0.19
    sv("s1", t, "block.snow.place" if i % 2 == 0 else "block.grass.place", i % 4, 0.9 + i * 0.05, 0.55)
    sf("s1", t, A.sfx_pop(360 + i * 60, 180 + i * 40), 0.28)
sf("s1", 2.6, A.sfx_sparkle(1568, 7, 0.06), 0.45)
# 2: typing
for dt in np.arange(0.3, 4.55, 0.062):
    sf("s2", float(dt + rng.random() * 0.025), A.sfx_tick(float(1300 + rng.random() * 1700)), 0.13)
sv("s2", 4.6, "block.note_block.pling", 0, 1.33, 0.4)
# 3: the model snaps together
sf("s3", 0.0, A.sfx_whoosh(0.4, 250, 2200, rising=True), 0.55)
for i in range(11):
    sv("s3", 0.45 + i * 0.24, "block.wood.place", i % 4, 0.85 + i * 0.075, 0.5)
sv("s3", 3.1, "entity.experience_orb.pickup", 0, 1.0, 0.5)
sf("s3", 3.15, A.sfx_sparkle(1318, 7, 0.07), 0.45)
for i in range(3):
    sf("s3", 1.3 + i * 0.35, A.sfx_pop(700 + i * 120, 320), 0.4)
# 4: save, walk, place, forest, recipe
sv("s4", 0.35, "ui.button.click", 0, 0.9, 0.5)
sv("s4", 0.46, "ui.button.click", 0, 1.1, 0.6)
sv("s4", 0.72, "block.note_block.bell", 0, 1.2, 0.35)
sf("s4", 1.1, A.sfx_whoosh(0.35, 400, 3000, rising=True), 0.55)
for i, dt in enumerate((1.25, 1.5, 1.75)):
    sv("s4", dt, "block.snow.step", i, 1.0, 0.6)
for i, dt in enumerate((2.05, 2.65, 2.9, 3.15, 3.4)):
    sv("s4", dt, "block.grass.place", i % 4, 0.9 + i * 0.07, 0.8)
    sf("s4", dt, A.sfx_pop(520 + i * 90, 1000 + i * 90), 0.45)
sf("s4", 3.45, A.sfx_sparkle(1568, 6, 0.05), 0.35)
sf("s4", 3.75, A.sfx_whoosh(0.3, 500, 3200, rising=False), 0.45)
for i, dt in enumerate((4.05, 4.25, 4.55)):
    sv("s4", dt, "entity.item.pickup", 0, 0.9 + i * 0.15, 0.55)
# 5: what next?
sf("s5", 0.5, A.sfx_pop(420, 900), 0.7)
sf("s5", 0.55, A.sfx_sparkle(1175, 6, 0.07), 0.4)
sv("s5", 1.0, "entity.villager.ambient", 0, 1.1, 0.25)
for i, dt in enumerate((2.15, 2.8, 3.45, 4.1)):
    sv("s5", dt, "block.note_block.pling", 0, 1.0 + 0.12 * i, 0.16)
sv("s5", 4.25, "ui.button.click", 0, 1.0, 0.45)
sv("s5", 5.0, "entity.player.levelup", 0, 1.0, 0.22)

music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "christmas_morning.mp3"), total + 0.6, start=6, fade_in=0.2, fade_out=1.2)
music *= 0.05 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
raw = mx.render(duck=0.45, duck_sfx=0.85)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, audio ok")
