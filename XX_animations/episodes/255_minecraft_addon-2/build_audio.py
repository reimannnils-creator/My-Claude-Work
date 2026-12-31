"""Episode 255: add-on part 2 (mystery present). Times of the effects match scene.js."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQ = [{"id": "s1", "pause": 4.4}, {"id": "s2", "pause": 4.6}, {"id": "s3", "pause": 3.8}, {"id": "s4", "pause": 4.2}, {"id": "s5", "pause": 4.4}, {"id": "s6", "pause": 5.0},
       {"id": "a0", "voice": "voice/title.mp3", "over": "s1", "offset": 0.1},
       {"id": "vtap", "voice": "voice/tap.mp3", "over": "s2", "offset": 1.8},
       {"id": "vgift", "voice": "voice/gift.mp3", "over": "s4", "offset": 1.8},
       {"id": "vboom", "voice": "voice/boom.mp3", "over": "s5", "offset": 1.45},
       {"id": "vnext", "voice": "voice/next.mp3", "over": "s6", "offset": 0.5}]
cues, total, clips = A.build_timeline(HERE, SEQ)
A.write_timeline(HERE, cues, total, {})
mx = A.Mixer(total)
mx.add_voice(clips)


def sv(cue, dt, ev, idx=0, pitch=1.0, gain=1.0):
    mx.add_sfx(A.vanilla(ev, idx, pitch, 1.0, 3.0), cues[cue]["start"] + dt, gain * 0.9)


def sf(cue, dt, x, gain=1.0):
    mx.add_sfx(x, cues[cue]["start"] + dt, gain * 0.5)


rng = np.random.default_rng(12)
# 1: the present drops, cards fly in, it starts to shake and hiss
sf("s1", 0.0, A.sfx_whoosh(0.4, 2600, 300, rising=False), 0.6)
sv("s1", 0.45, "block.wool.place", 0, 0.8, 1.0)
sf("s1", 0.45, A.sfx_thud(0.25, 150, 55), 0.8)
for dt in (0.15, 1.25):
    sf("s1", dt, A.sfx_pop(520, 900), 0.55)
sv("s1", 2.35, "entity.creeper.primed", 0, 1.0, 0.55)
sf("s1", 3.0, A.sfx_whoosh(0.3, 500, 2400, rising=True), 0.5)
# 2: typing
for dt in np.arange(0.25, 3.4, 0.062):
    sf("s2", float(dt + rng.random() * 0.025), A.sfx_tick(float(1300 + rng.random() * 1700)), 0.13)
sf("s2", 2.9, A.sfx_pop(700, 1100), 0.45)
sf("s2", 3.35, A.sfx_thud(0.25, 130, 50), 0.6)
# 3: the model and the recipe
for i in range(9):
    sv("s3", 0.15 + i * 0.13, "block.wool.place", i % 4, 0.9 + i * 0.07, 0.5)
for i, dt in enumerate((2.0, 2.2, 2.4)):
    sf("s3", dt, A.sfx_pop(500 + i * 110, 320), 0.4)
sv("s3", 2.8, "entity.experience_orb.pickup", 0, 1.0, 0.5)
sf("s3", 2.8, A.sfx_sparkle(1318, 7, 0.07), 0.4)
# 4: walk, place, tap, gift
for i, dt in enumerate((0.05, 0.25, 0.42)):
    sv("s4", dt, "block.snow.step", i, 1.0, 0.6)
sv("s4", 0.55, "block.wool.place", 1, 0.9, 0.9)
sv("s4", 1.45, "ui.button.click", 0, 1.0, 0.6)
sv("s4", 1.52, "entity.player.levelup", 0, 1.1, 0.5)
sf("s4", 1.55, A.sfx_sparkle(1568, 9, 0.05), 0.5)
for i, dt in enumerate((1.9, 2.15, 2.4)):
    sv("s4", dt, "entity.item.pickup", 0, 0.9 + i * 0.2, 0.5)
# 5: tap, fuse, boom, landing
sv("s5", 0.7, "ui.button.click", 0, 1.0, 0.6)
sv("s5", 0.75, "entity.creeper.primed", 0, 1.0, 1.0)
sf("s5", 1.0, A.sfx_whoosh(1.35, 200, 2600, rising=True), 0.4)
sv("s5", 2.35, "entity.generic.explode", 0, 1.0, 0.9)
sf("s5", 2.35, A.sfx_thud(0.5, 110, 35), 0.9)
sv("s5", 2.45, "entity.player.hurt", 0, 1.0, 0.8)
sv("s5", 2.92, "entity.player.big_fall", 0, 1.0, 0.8)
# 6: what next?
sf("s6", 0.4, A.sfx_pop(420, 900), 0.7)
sf("s6", 0.45, A.sfx_sparkle(1175, 6, 0.07), 0.4)
for i, dt in enumerate((1.9, 2.5, 3.1)):
    sv("s6", dt, "block.note_block.pling", 0, 1.0 + 0.12 * i, 0.18)
sv("s6", 3.45, "ui.button.click", 0, 1.0, 0.45)
sv("s6", 4.2, "entity.player.levelup", 0, 1.0, 0.22)

music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "christmas_bells.mp3"), total + 0.6, start=4, fade_in=0.2, fade_out=1.2)
music *= 0.042 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
raw = mx.render(duck=0.65, duck_sfx=0.8)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, audio ok")
