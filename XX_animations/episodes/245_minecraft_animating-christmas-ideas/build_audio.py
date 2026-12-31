"""Episode 245: Animating your Minecraft ideas, Christmas edition (3D snow world; action beats + short reactions)."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQ = [{"id": "open", "pause": 0.15}, {"id": "a0", "voice": "voice/a0.mp3", "gap": 0.0},
       {"id": "i1", "voice": "voice/i1.mp3", "gap": 0.2}, {"id": "r1", "voice": "voice/r1.mp3", "gap": 1.4},
       {"id": "i2", "voice": "voice/i2.mp3", "gap": 0.2}, {"id": "r2", "voice": "voice/r2.mp3", "gap": 1.1},
       {"id": "i3", "voice": "voice/i3.mp3", "gap": 0.2}, {"id": "r3", "voice": "voice/r3.mp3", "gap": 1.0},
       {"id": "z0", "voice": "voice/z0.mp3", "gap": 0.0}, {"id": "end", "pause": 2.6}]
cues, total, clips = A.build_timeline(HERE, SEQ)
A.write_timeline(HERE, cues, total, dict(cmt=cues["z0"]["start"]))
mx = A.Mixer(total)
mx.add_voice(clips)


def sv(cue, dt, ev, idx=0, pitch=1.0, gain=1.0):
    mx.add_sfx(A.vanilla(ev, idx, pitch, 1.0, 3.0), cues[cue]["start"] + dt, gain * 0.9)


def sf(cue, dt, x, gain=1.0):
    mx.add_sfx(x, cues[cue]["start"] + dt, gain * 0.5)


sv("a0", 0.0, "entity.player.levelup", 0, 1.0, 0.3)
sv("a0", 0.05, "block.note_block.bell", 0, 1.0, 0.35)
for i, dt in enumerate((0.3, 0.55, 0.8)):
    sv("a0", dt, "block.snow.step", i, 1.0, 0.5)
for c in ("i1", "i2", "i3"):
    for i, dt in enumerate((0.05, 0.27, 0.49, 0.71)):
        sv(c, dt, "block.snow.step", i, 1.0, 0.55)
    sf(c, -0.25, A.sfx_whoosh(0.3, 500, 2200, rising=True), 0.4)
# idea 1: the nervous creeper
for i, dt in enumerate((0.45, 0.85, 1.25, 1.65, 2.05)):
    sv("i1", dt, "block.snow.step", i, 0.8, 0.45)
sf("i1", 1.2, A.sfx_pop(500, 180), 0.6)
sf("i1", 2.2, A.sfx_pop(620, 200), 0.6)
sv("i1", 2.9, "entity.creeper.primed", 0, 1.0, 1.0)
sv("i1", 4.35, "entity.generic.explode", 0, 1.0, 0.8)
sf("i1", 4.4, A.sfx_whoosh(0.5, 400, 2500, rising=True), 0.5)
sv("r1", 1.3, "block.chest.open", 0, 1.3, 0.8)
sv("r1", 1.55, "block.note_block.bell", 0, 1.2, 0.6)
sf("r1", 3.6, A.sfx_pop(700, 250), 0.6)
# idea 2: netherite present
sv("i2", 1.15, "block.chest.open", 0, 1.0, 1.0)
sv("i2", 1.35, "entity.player.levelup", 0, 1.0, 0.6)
sv("i2", 2.6, "item.armor.equip_netherite", 0, 1.0, 1.0)
sv("i2", 3.05, "item.armor.equip_netherite", 1, 1.0, 1.0)
sv("r2", 0.9, "entity.firework_rocket.blast", 0, 1.0, 0.5)
sv("r2", 1.6, "entity.firework_rocket.twinkle", 0, 1.0, 0.5)
# idea 3: everything red
sv("i3", 1.0, "block.note_block.pling", 0, 1.4, 0.9)
sf("i3", 1.05, A.sfx_whoosh(0.9, 200, 1600, rising=True), 0.8)
for i, dt in enumerate((2.0, 2.35, 2.7, 3.0)):
    sv("i3", dt + 0.35, "block.stone.place", i, 0.9, 0.9)
sv("z0", 0.0, "block.note_block.bell", 0, 1.0, 0.7)
sv("z0", 1.3, "entity.firework_rocket.blast", 0, 1.0, 0.5)
sv("z0", 2.1, "entity.firework_rocket.large_blast", 0, 1.0, 0.45)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "christmas_bells.mp3"), total + 0.6, start=4)
music *= 0.024 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
raw = mx.render(duck=0.5, duck_sfx=0.9)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, audio ok")
