"""Episode 288: Animating your Minecraft ideas #7 (silent action beats + vanilla sounds, short character voice)."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQ = [{"id": "open", "pause": 0.15}, {"id": "a0", "voice": "voice/a0.mp3", "gap": 0.0},
       {"id": "i1", "pause": 5.7}, {"id": "r1", "voice": "voice/r1.mp3", "over": "i1", "offset": 4.4},
       {"id": "i2", "pause": 5.9}, {"id": "r2", "voice": "voice/r2.mp3", "over": "i2", "offset": 3.6},
       {"id": "i3", "pause": 5.6}, {"id": "r3", "voice": "voice/r3.mp3", "over": "i3", "offset": 3.2},
       {"id": "i4", "pause": 5.6}, {"id": "r4", "voice": "voice/r4.mp3", "over": "i4", "offset": 3.6},
       {"id": "z0", "voice": "voice/z0.mp3", "gap": 0.1}, {"id": "end", "pause": 2.4}]
cues, total, clips = A.build_timeline(HERE, SEQ)
A.write_timeline(HERE, cues, total, dict(cmt=cues["z0"]["start"]))
mx = A.Mixer(total)
mx.add_voice(clips)


def sv(cue, u, ev, idx=0, pitch=1.0, gain=1.0):      # u = gag time (the picture starts 0.1 s before the cue)
    mx.add_sfx(A.vanilla(ev, idx, pitch, 1.0, 3.0), cues[cue]["start"] + u - 0.1, gain * 0.9)


def sf(cue, u, x, gain=1.0):
    mx.add_sfx(x, cues[cue]["start"] + u - 0.1, gain * 0.5)


sf("a0", 0.1, A.sfx_whoosh(0.3, 500, 2200, rising=True), 0.5)
for c in ("i1", "i2", "i3", "i4"):
    for i, u in enumerate((0.2, 0.45, 0.7)):
        sv(c, u, "block.grass.step", i, 1.0, 0.5)
# milkshake rockets
sv("i1", 1.35, "entity.generic.drink", 0, 1.0, 0.9)
sv("i1", 1.75, "entity.generic.drink", 1, 1.0, 0.9)
sv("i1", 2.45, "entity.firework_rocket.launch", 0, 1.0, 1.1)
sv("i1", 3.2, "entity.firework_rocket.blast", 0, 1.0, 0.6)
sv("i1", 3.55, "entity.firework_rocket.blast", 1, 1.1, 0.5)
sv("i1", 3.9, "entity.firework_rocket.twinkle", 0, 1.0, 0.4)
sv("i1", 4.45, "entity.generic.splash", 0, 1.0, 0.3)
# blacksmith
for i, u in enumerate((0.45, 0.65, 0.85, 1.05)):
    sv("i2", u, "block.stone.place", i, 0.9 + 0.1 * i, 0.8)
sv("i2", 1.3, "block.wool.place", 0, 1.0, 0.9)
for i, u in enumerate((1.95, 2.4, 2.85)):
    sv("i2", u, "block.anvil.use", 0, 1.0 + 0.05 * i, 0.5)
sv("i2", 3.1, "block.fire.ambient", 0, 1.0, 0.3)
sv("i2", 4.35, "block.lava.extinguish", 0, 1.0, 0.35)
# bread shop
for i, u in enumerate((0.45, 0.65, 0.95)):
    sv("i3", u, "block.wood.place", i, 1.0, 0.8)
sv("i3", 2.0, "entity.villager.ambient", 0, 1.0, 0.8)
sf("i3", 3.1, A.sfx_whoosh(0.4, 500, 2000, rising=True), 0.4)
sf("i3", 4.05, A.sfx_xp(), 0.4)
sv("i3", 4.5, "entity.villager.yes", 0, 1.0, 0.5)
# star bomb
sf("i4", 1.85, A.sfx_whoosh(1.0, 300, 2600, rising=True), 0.6)
sv("i4", 3.0, "entity.firework_rocket.large_blast", 0, 1.0, 0.9)
sf("i4", 3.0, A.sfx_thud(0.6, 90, 35), 0.8)
for k, u in enumerate((3.5, 3.8, 4.15, 4.45, 4.8)):
    sv("i4", u, "entity.firework_rocket.blast", k, 0.9 + 0.08 * k, 0.3)
sv("i4", 4.6, "entity.firework_rocket.twinkle", 0, 1.0, 0.35)
for c in ("i2", "i3", "i4"):
    sf(c, -0.15, A.sfx_whoosh(0.3, 500, 2200, rising=True), 0.4)
for i, u in enumerate((0.2, 0.44, 0.68, 0.92)):
    sv("z0", u, "block.grass.step", i, 1.0, 0.4)
sf("z0", 1.3, A.sfx_pop(900, 300), 0.25)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "comedy_bounce.mp3"), total + 0.6, start=20)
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
