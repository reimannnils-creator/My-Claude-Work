"""Episode 254: Animating your Minecraft ideas #5 (silent action beats + vanilla sounds, short character voice)."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQ = [{"id": "open", "pause": 0.15}, {"id": "a0", "voice": "voice/a0.mp3", "gap": 0.0},
       {"id": "i1", "pause": 6.3}, {"id": "r1", "voice": "voice/r1.mp3", "over": "i1", "offset": 3.9},
       {"id": "i2", "pause": 3.9}, {"id": "r2", "voice": "voice/r2.mp3", "gap": 1.0},
       {"id": "i3", "pause": 3.9}, {"id": "r3", "voice": "voice/r3.mp3", "gap": 0.9},
       {"id": "i4", "pause": 4.4}, {"id": "r4", "voice": "voice/r4.mp3", "gap": 0.6},
       {"id": "z0", "voice": "voice/z0.mp3", "gap": 0.0}, {"id": "end", "pause": 2.8}]
cues, total, clips = A.build_timeline(HERE, SEQ)
A.write_timeline(HERE, cues, total, dict(cmt=cues["z0"]["start"]))
mx = A.Mixer(total)
mx.add_voice(clips)


def sv(cue, u, ev, idx=0, pitch=1.0, gain=1.0):      # u = gag time (the picture starts 0.1 s before the cue)
    mx.add_sfx(A.vanilla(ev, idx, pitch, 1.0, 3.0), cues[cue]["start"] + u - 0.1, gain * 0.9)


def sf(cue, u, x, gain=1.0):
    mx.add_sfx(x, cues[cue]["start"] + u - 0.1, gain * 0.5)


sf("a0", 0.1, A.sfx_whoosh(0.3, 500, 2200, rising=True), 0.5)
# emerald armour, sword, villager
for i, u in enumerate((1.12, 1.47, 1.82, 2.17)):
    sv("i1", u, "item.armor.equip_netherite" if i % 2 else "item.armor.equip_iron", i, 1.15, 1.0)
sv("i1", 2.55, "block.amethyst_block.chime", 0, 1.0, 1.0)
sv("i1", 2.62, "entity.player.levelup", 0, 1.3, 0.35)
sv("i1", 3.4, "block.grass.step", 1, 0.8, 0.8)
sv("i1", 3.75, "block.grass.step", 2, 0.8, 0.8)
sv("i1", 4.45, "entity.villager.ambient", 0, 1.0, 1.0)
sv("i1", 5.0, "entity.villager.trade", 0, 1.0, 0.7)
# water clutch
sf("i2", 0.4, A.sfx_whoosh(1.8, 300, 2400, rising=True), 0.5)
sv("i2", 1.95, "item.bucket.empty", 0, 1.0, 1.0)
sv("i2", 2.3, "entity.player.big_fall", 0, 1.0, 1.0)
sv("i2", 2.34, "entity.player.hurt", 0, 1.0, 0.8)
sv("i2", 2.45, "entity.player.splash", 0, 1.0, 0.35)
# robot: a metal clank per step, a wave and a beep
for i in range(6):
    sv("i3", 0.5 + i * 0.4, "block.stone.step", i, 0.55, 1.0)
    sf("i3", 0.5 + i * 0.4, A.sfx_thud(0.18, 140, 60), 0.8)
sv("i3", 3.05, "block.anvil.use", 0, 1.5, 0.35)
sv("i3", 3.35, "block.note_block.pling", 0, 1.4, 0.8)
sv("i3", 3.55, "block.note_block.pling", 0, 1.9, 0.8)
# frostbite: the zombie shambles in, groans, throws an ice ball; the ice closes and breaks
for i, u in enumerate((0.35, 0.8, 1.25, 1.7)):
    sv("i4", u, "entity.frostbite.step", i, 1.0, 1.0)
sv("i4", 1.05, "entity.frostbite.ambient", 0, 1.0, 1.4)
sv("i4", 2.45, "entity.ice_ball.throw", 0, 1.0, 1.0)
sv("i4", 2.87, "entity.ice_ball.break", 0, 1.0, 1.3)
sv("i4", 3.0, "block.snow.place", 0, 0.7, 1.0)
sv("i4", 3.4, "entity.frostbite.ambient", 2, 1.1, 1.2)
sv("i4", 3.55, "block.glass.break", 0, 1.4, 0.45)
sv("i4", 4.1, "block.glass.break", 1, 1.0, 1.0)

for c in ("i1", "i2", "i3", "i4"):
    if c != "i2":
        for i, u in enumerate((0.15, 0.37, 0.59, 0.81)):
            sv(c, u, "block.grass.step", i, 1.0, 0.45)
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
