"""Episode 288: Animating your Minecraft ideas #7 (silent action beats + vanilla sounds, short character voice)."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQ = [{"id": "open", "pause": 0.15}, {"id": "a0", "voice": "voice/a0.mp3", "gap": 0.0},
       {"id": "i1", "pause": 6.35}, {"id": "r1", "voice": "voice/r1.mp3", "over": "i1", "offset": 3.9},
       {"id": "i2", "pause": 5.7}, {"id": "r2", "voice": "voice/r2.mp3", "over": "i2", "offset": 3.9},
       {"id": "i3", "pause": 6.1}, {"id": "r3", "voice": "voice/r3.mp3", "over": "i3", "offset": 4.15},
       {"id": "i4", "pause": 6.4}, {"id": "r4", "voice": "voice/r4.mp3", "over": "i4", "offset": 3.75},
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
# roller skates
sv("i1", 1.15, "entity.player.levelup", 0, 1.4, 0.25)
for i in range(9):
    sf("i1", 1.6 + i * 0.26, A.sfx_whoosh(0.25, 300, 900, rising=i % 2 == 0), 0.35)
sf("i1", 3.9, A.sfx_thud(0.6, 100, 40), 0.9)
sv("i1", 3.9, "block.grass.break", 0, 0.9, 1.0) if False else sv("i1", 3.9, "block.wool.place", 0, 0.8, 1.0)
# solar system
sf("i2", 1.1, A.sfx_whoosh(0.9, 300, 2200, rising=True), 0.4)
for k in range(8):
    sv("i2", 1.5 + k * 0.26, "block.note_block.bell", 0, 0.8 + 0.09 * k, 0.16)
sf("i2", 3.7, A.sfx_pop(260, 220), 0.7)
sf("i2", 3.7, A.sfx_thud(0.4, 140, 60), 0.5)
# command block
sv("i3", 0.75, "block.stone.place", 0, 1.0, 0.9)
for k in range(8):
    sf("i3", 1.2 + k * 0.12, A.sfx_tick(1500), 0.22)
    sf("i3", 2.9 + k * 0.12, A.sfx_tick(1700), 0.22)
sf("i3", 2.45, A.sfx_whoosh(0.5, 2000, 300, rising=False), 0.4)
for k, u in enumerate((4.0, 4.25, 4.5, 4.75, 5.0, 5.25)):
    sv("i3", u, "entity.firework_rocket.large_blast" if k == 2 else "entity.firework_rocket.blast", 0, 0.9 + 0.07 * k, 0.4 if k == 2 else 0.25)
sv("i3", 4.9, "entity.firework_rocket.twinkle", 0, 1.0, 0.3)
# redstone lamps
sv("i4", 1.7, "block.stone.place", 1, 1.0, 0.9)
for k, u in enumerate((2.3, 2.65, 3.0, 3.35)):
    sf("i4", u, A.sfx_tick(2200), 0.5)
    sv("i4", u, "block.note_block.pling", 0, 0.9 + 0.18 * k, 0.22)
sv("i4", 3.75, "entity.player.levelup", 0, 1.0, 0.2)
for c in ("i2", "i3", "i4"):
    sf(c, -0.15, A.sfx_whoosh(0.3, 500, 2200, rising=True), 0.4)
for i, u in enumerate((0.2, 0.44, 0.68, 0.92)):
    sv("z0", u, "block.grass.step", i, 1.0, 0.4)
sf("z0", 1.3, A.sfx_pop(900, 300), 0.25)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "comedy_bounce.mp3"), total + 0.6, start=8)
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
