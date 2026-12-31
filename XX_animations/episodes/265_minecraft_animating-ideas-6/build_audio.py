"""Episode 265: Animating your Minecraft ideas #6 (silent action beats + vanilla sounds, short character voice)."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQ = [{"id": "open", "pause": 0.15}, {"id": "a0", "voice": "voice/a0.mp3", "gap": 0.0},
       {"id": "i1", "pause": 5.6}, {"id": "r1", "voice": "voice/r1.mp3", "over": "i1", "offset": 2.85},
       {"id": "i2", "pause": 4.6}, {"id": "r2", "voice": "voice/r2.mp3", "over": "i2", "offset": 2.8},
       {"id": "i3", "pause": 4.9}, {"id": "r3", "voice": "voice/r3.mp3", "over": "i3", "offset": 2.0},
       {"id": "i4", "pause": 5.2}, {"id": "r4", "voice": "voice/r4.mp3", "over": "i4", "offset": 3.95},
       {"id": "z0", "voice": "voice/z0.mp3", "gap": 0.1}, {"id": "end", "pause": 2.6}]
cues, total, clips = A.build_timeline(HERE, SEQ)
A.write_timeline(HERE, cues, total, dict(cmt=cues["z0"]["start"]))
mx = A.Mixer(total)
mx.add_voice(clips)


def sv(cue, u, ev, idx=0, pitch=1.0, gain=1.0):      # u = gag time (the picture starts 0.1 s before the cue)
    mx.add_sfx(A.vanilla(ev, idx, pitch, 1.0, 3.0), cues[cue]["start"] + u - 0.1, gain * 0.9)


def sf(cue, u, x, gain=1.0):
    mx.add_sfx(x, cues[cue]["start"] + u - 0.1, gain * 0.5)


sf("a0", 0.1, A.sfx_whoosh(0.3, 500, 2200, rising=True), 0.5)
# zombies against the frostbite
for i, u in enumerate((0.25, 0.55, 0.85, 1.15)):
    sv("i1", u, "entity.frostbite.step", i, 1.0, 0.8)
sv("i1", 0.5, "entity.zombie.ambient", 0, 1.0, 1.0)
sv("i1", 0.95, "entity.husk.ambient", 0, 1.0, 0.9)
sv("i1", 1.45, "entity.frostbite.ambient", 0, 1.0, 1.1)
for t0, hit in ((1.75, 2.2), (2.85, 3.3)):
    sv("i1", t0, "entity.ice_ball.throw", 0, 1.0, 1.0)
    sv("i1", hit, "entity.ice_ball.break", 0, 1.0, 1.3)
    sv("i1", hit + 0.12, "block.glass.break", 0, 1.3, 0.4)
sv("i1", 3.05, "entity.zombie.ambient", 1, 1.8, 0.45)
sv("i1", 3.55, "entity.ice_ball.throw", 0, 1.1, 0.5)
sv("i1", 3.95, "entity.ice_ball.break", 0, 1.1, 0.45)
sf("i1", 3.75, A.sfx_whoosh(0.7, 300, 2600, rising=True), 0.35)
sv("i1", 4.55, "entity.player.attack.strong", 0, 1.0, 1.2)
sv("i1", 4.57, "entity.frostbite.hurt", 0, 1.0, 1.2)
sv("i1", 4.95, "entity.zombie.ambient", 2, 1.9, 1.0)
# snow man ... lava man
for i, u in enumerate((0.2, 0.45, 0.7)):
    sv("i2", u, "block.grass.step", i, 1.0, 0.5)
sv("i2", 1.0, "entity.snow_golem.shoot", 0, 1.0, 1.0)
sv("i2", 1.35, "block.snow.break", 0, 1.0, 1.0)
sf("i2", 1.75, A.sfx_whoosh(0.6, 200, 1800, rising=True), 0.6)
sv("i2", 2.3, "item.bucket.empty_lava", 0, 0.8, 0.55)
sv("i2", 2.35, "entity.generic.explode", 0, 1.3, 0.12)
for i, u in enumerate((2.4, 2.6, 3.95)):
    sv("i2", u, "block.lava.pop", i, 1.0, 0.5)
sv("i2", 3.0, "entity.firework_rocket.launch", 0, 0.7, 0.45)
sv("i2", 3.4, "entity.dragon_fireball.explode", 0, 1.1, 0.25)
sv("i2", 3.45, "block.fire.ambient", 0, 1.0, 0.18)
sv("i2", 3.5, "entity.player.hurt", 0, 1.0, 0.45)
# chicken jockey
for i, u in enumerate((0.2, 0.45, 0.7)):
    sv("i3", u, "block.grass.step", i, 1.0, 0.5)
sf("i3", 1.35, A.sfx_whoosh(0.8, 300, 2400, rising=True), 0.7)
for i, u in enumerate((1.5, 1.95, 2.65, 3.05, 3.45)):
    sv("i3", u, "entity.chicken.ambient", i, 1.15, 0.65 if 1.9 < u < 3.2 else 1.1)
sv("i3", 1.75, "entity.zombie.ambient", 0, 1.9, 0.6)
sv("i3", 2.9, "entity.zombie.ambient", 1, 1.9, 0.4)
for i in range(10):
    sv("i3", 1.4 + i * 0.23, "block.grass.step", i, 1.6, 0.7)
sv("i3", 3.85, "entity.chicken.egg", 0, 1.0, 1.3)
sv("i3", 4.25, "block.snow.break", 1, 1.6, 1.1)
sv("i3", 4.45, "entity.chicken.ambient", 0, 0.9, 1.0)
# nuke
for i, u in enumerate((0.2, 0.45, 0.7)):
    sv("i4", u, "block.grass.step", i, 1.0, 0.5)
sv("i4", 1.25, "ui.button.click", 0, 0.8, 1.2)
for i, u in enumerate((1.4, 1.9, 2.4)):
    sv("i4", u, "block.note_block.pling", 0, 1.0 + i * 0.25, 0.9)
sv("i4", 1.9, "entity.tnt.primed", 0, 0.9, 1.0)
sf("i4", 2.2, A.sfx_whoosh(0.8, 200, 2600, rising=False), 1.0)
for u, idx, pitch, gain in ((3.0, 0, 0.65, 1.1), (3.08, 1, 0.9, 0.7)):      # short tail, the line "worth it" follows
    x = A.vanilla("entity.generic.explode", idx, pitch, 1.0, 1.05)
    x[-int(0.5 * A.SR):] *= np.linspace(1.0, 0.0, int(0.5 * A.SR), dtype=np.float32)
    sf("i4", u, x, gain * 1.8)
sf("i4", 3.0, A.sfx_thud(0.6, 90, 35), 1.3)
sv("i4", 4.3, "block.fire.ambient", 1, 1.0, 0.2)
for c in ("i2", "i3", "i4"):
    sf(c, -0.15, A.sfx_whoosh(0.3, 500, 2200, rising=True), 0.4)
for i, u in enumerate((0.2, 0.44, 0.68, 0.92)):
    sv("z0", u, "block.grass.step", i, 1.0, 0.4)
sf("z0", 1.3, A.sfx_pop(900, 300), 0.6)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "comedy_bounce.mp3"), total + 0.6, start=2)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
mx.masking_report(cues, 0.9)
raw = mx.render(duck=0.5, duck_sfx=0.75)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, audio ok")
