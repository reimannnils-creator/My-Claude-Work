"""Episode 250: Animating your Minecraft ideas, Christmas edition 2 (3D snow world + lava trash castle). Action beats + short reactions."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQ = [{"id": "open", "pause": 0.15}, {"id": "a0", "voice": "voice/a0.mp3", "gap": 0.0},
       {"id": "i1", "voice": "voice/i1.mp3", "gap": 0.2}, {"id": "r1", "voice": "voice/r1.mp3", "gap": 1.0},
       {"id": "i2", "voice": "voice/i2.mp3", "gap": 0.2}, {"id": "r2", "voice": "voice/r2.mp3", "gap": 1.1},
       {"id": "i3", "voice": "voice/i3.mp3", "gap": 0.2}, {"id": "r3", "voice": "voice/r3.mp3", "gap": 1.3},
       {"id": "i4", "voice": "voice/i4.mp3", "gap": 0.2}, {"id": "r4", "voice": "voice/r4.mp3", "gap": 0.8},
       {"id": "z0", "voice": "voice/z0.mp3", "gap": 0.0}, {"id": "end", "pause": 2.4}]
cues, total, clips = A.build_timeline(HERE, SEQ)
A.write_timeline(HERE, cues, total, dict(cmt=cues["z0"]["start"]))
mx = A.Mixer(total)
mx.add_voice(clips)


def sv(cue, dt, ev, idx=0, pitch=1.0, gain=1.0):
    mx.add_sfx(A.vanilla(ev, idx, pitch, 1.0, 3.0), cues[cue]["start"] + dt, gain * 0.9)


def sf(cue, dt, x, gain=1.0):
    mx.add_sfx(x, cues[cue]["start"] + dt, gain * 0.5)


sv("a0", 0.0, "entity.player.levelup", 0, 1.0, 0.6)
sv("a0", 0.05, "block.note_block.bell", 0, 1.0, 0.7)
sv("a0", 0.7, "entity.pig.ambient", 0, 1.0, 1.0)
for c in ("i1", "i2", "i3"):
    for i, dt in enumerate((0.05, 0.27, 0.49, 0.71)):
        sv(c, dt, "block.snow.step", i, 1.0, 0.55)
    sf(c, -0.25, A.sfx_whoosh(0.3, 500, 2200, rising=True), 0.4)
sf("i4", -0.25, A.sfx_whoosh(0.3, 500, 2200, rising=True), 0.4)
# idea 1: snow golem strikes back
sf("i1", 1.25, A.sfx_whoosh(0.35, 400, 2000, rising=True), 0.6)
sv("i1", 1.7, "block.snow.break", 0, 1.0, 1.0)
sv("i1", 1.75, "entity.snow_golem.hurt", 0, 1.0, 1.0)
k = 0
t = 2.45
while t < 4.4:
    sv("i1", t, "entity.snow_golem.shoot", 0, 1.0 + 0.1 * (k % 3), 0.55)
    sv("i1", t + 0.33, "block.snow.hit", k, 1.0, 0.8)
    t += 0.14
    k += 1
sv("i1", 4.55, "block.snow.place", 0, 0.8, 1.0)
sv("r1", 1.7, "entity.snow_golem.shoot", 0, 0.8, 0.6)
# idea 2: the ghost
sv("i2", 0.95, "entity.enderman.stare", 0, 1.2, 0.25)
sv("i2", 1.85, "entity.enderman.teleport", 0, 1.2, 0.8)
sv("i2", 2.65, "entity.enderman.teleport", 1, 1.1, 0.7)
sf("i2", 3.3, A.sfx_tick(300), 0.6)
sv("i2", 4.3, "entity.enderman.scream", 0, 1.1, 0.55)
sf("r2", -0.05, A.sfx_whoosh(0.4, 300, 2500, rising=True), 0.6)
sf("r2", 2.3, A.sfx_pop(700, 250), 0.6)
# idea 3: the flying pig
for i, dt in enumerate((0.55, 1.15, 2.5, 3.4)):
    sv("i3", dt, "entity.pig.ambient", i, 1.0 + 0.05 * i, 1.0)
for i, dt in enumerate((1.45, 1.7, 1.95)):
    sf("i3", dt, A.sfx_pop(600 + 120 * i, 220), 0.8)
sf("i3", 2.2, A.sfx_whoosh(0.9, 250, 1800, rising=True), 0.6)
sf("i3", 4.35, A.sfx_fall(0.45), 0.6)
sv("i3", 4.85, "block.wood.place", 0, 0.8, 1.0)
sv("i3", 4.9, "entity.player.hurt", 0, 1.0, 0.7)
sv("r3", 1.6, "entity.pig.ambient", 1, 1.2, 0.9)
sv("r3", 1.9, "entity.firework_rocket.twinkle", 0, 1.0, 0.5)
# idea 4: milk armor into the lava trash castle
for i, dt in enumerate(np.arange(0.25, 3.3, 0.42)):
    sv("i4", float(dt), "block.snow.step", i, 1.0, 0.55)
sv("i4", 3.35, "entity.villager.no", 0, 0.9, 0.9)
sf("i4", 4.55, A.sfx_whoosh(0.35, 400, 1800, rising=True), 0.6)
sv("i4", 5.7, "item.bucket.empty_lava", 0, 1.0, 1.0)
sv("i4", 5.8, "block.lava.extinguish", 0, 1.0, 0.8)
sv("i4", 5.95, "entity.player.levelup", 0, 1.0, 0.5)
for dt in (6.6, 7.9, 9.3):
    sv("i4", dt, "block.lava.pop", 0, 1.0, 0.8)
sv("z0", 0.0, "block.note_block.bell", 0, 1.0, 0.7)
sv("z0", 1.6, "entity.firework_rocket.blast", 0, 1.0, 0.45)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "christmas_bells.mp3"), total + 0.6, start=14)
music *= 0.024 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
raw = mx.render(duck=0.5, duck_sfx=0.9)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, audio ok")
