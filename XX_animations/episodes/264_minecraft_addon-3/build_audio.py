"""Episode 264: add-on part 3 (Santa villager). Times of the effects match scene.js."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQ = [{"id": "s1", "pause": 7.3}, {"id": "s2", "pause": 4.2}, {"id": "s3", "pause": 5.1}, {"id": "s4", "pause": 8.0}, {"id": "s5", "pause": 4.4}, {"id": "s6", "pause": 4.6}]
SEQ += [{"id": i, "voice": f"voice/{i}.mp3", "over": over, "offset": off} for i, over, off in (
    ("a0", "s1", 0.15), ("code", "s2", 0.3), ("t1a", "s3", 0.15), ("t1b", "s3", 2.4), ("t2a", "s4", 0.1),
    ("t2b", "s4", 5.5), ("hat", "s5", 0.15), ("look", "s5", 2.8), ("vnext", "s6", 0.3))]
cues, total, clips = A.build_timeline(HERE, SEQ)
A.write_timeline(HERE, cues, total, {})
mx = A.Mixer(total)
mx.add_voice(clips)


def sv(cue, dt, ev, idx=0, pitch=1.0, gain=1.0):
    mx.add_sfx(A.vanilla(ev, idx, pitch, 1.0, 3.0), cues[cue]["start"] + dt, gain * 0.9)


def sf(cue, dt, x, gain=1.0):
    mx.add_sfx(x, cues[cue]["start"] + dt, gain * 0.5)


rng = np.random.default_rng(12)
# 1: the comment drops in, Santa walks up through the snow
sf("s1", 0.0, A.sfx_whoosh(0.4, 2600, 300, rising=False), 0.5)
sf("s1", 0.15, A.sfx_pop(520, 900), 0.55)
for i, dt in enumerate((0.45, 0.75, 1.05, 1.35, 1.65, 1.95)):
    sv("s1", dt, "block.snow.step", i, 0.9, 0.55)
for i, dt in enumerate((0.5, 0.8, 1.1)):
    sv("s1", dt, "block.wool.place", i, 1.2, 0.4)
sv("s1", 2.55, "entity.villager.yes", 0, 1.0, 0.35)
sf("s1", 2.45, A.sfx_pop(700, 1100), 0.45)
sf("s1", 2.95, A.sfx_pop(560, 900), 0.45)
# 2: typing
for dt in np.arange(0.25, 3.2, 0.062):
    sf("s2", float(dt + rng.random() * 0.025), A.sfx_tick(float(1300 + rng.random() * 1700)), 0.13)
sf("s2", 2.6, A.sfx_pop(700, 1100), 0.45)
sf("s2", 3.15, A.sfx_thud(0.25, 130, 50), 0.6)
# 3: good: walk, tap, diamond
for i, dt in enumerate((0.1, 0.35, 0.6, 0.82)):
    sv("s3", dt, "block.snow.step", i, 1.0, 0.55)
sv("s3", 1.2, "ui.button.click", 0, 1.0, 0.5)
sv("s3", 1.32, "entity.villager.yes", 0, 1.05, 0.55)
sf("s3", 1.5, A.sfx_whoosh(0.5, 500, 2600, rising=True), 0.45)
sv("s3", 2.05, "entity.item.pickup", 0, 1.0, 0.8)
sv("s3", 2.08, "entity.player.levelup", 0, 1.15, 0.28)
sf("s3", 2.1, A.sfx_sparkle(1568, 9, 0.05), 0.3)
# 4: naughty: punch, night, next day, coal on the head
for i, dt in enumerate((0.1, 0.32, 0.54)):
    sv("s4", dt, "block.snow.step", i, 1.0, 0.45)
sv("s4", 2.45, "entity.player.attack.strong", 0, 1.0, 0.9)
sv("s4", 2.48, "entity.villager.hurt", 0, 1.0, 0.8)
sf("s4", 2.6, A.sfx_thud(0.25, 140, 55), 0.5)
sf("s4", 3.15, A.sfx_whoosh(0.5, 1800, 300, rising=False), 0.6)
sv("s4", 3.6, "block.note_block.pling", 0, 1.2, 0.35)
for i, dt in enumerate((3.75, 3.98, 4.21)):
    sv("s4", dt, "block.snow.step", i, 1.0, 0.55)
sv("s4", 4.55, "ui.button.click", 0, 1.0, 0.5)
sv("s4", 4.66, "entity.villager.no", 0, 1.0, 1.0)
sf("s4", 4.8, A.sfx_whoosh(0.55, 2400, 400, rising=False), 0.55)
sf("s4", 5.35, A.sfx_thud(0.3, 170, 60), 0.9)
sv("s4", 5.36, "entity.player.hurt", 0, 1.0, 0.35)
# 5: recipe, the hat falls on the head
for i, dt in enumerate((0.35, 0.55, 0.75)):
    sv("s5", dt, "block.wool.place", i, 0.9 + i * 0.1, 0.4)
sv("s5", 0.95, "block.snow.break", 0, 1.3, 0.3)
sv("s5", 1.35, "entity.experience_orb.pickup", 0, 1.0, 0.25)
sf("s5", 1.5, A.sfx_whoosh(0.8, 2400, 300, rising=False), 0.5)
sv("s5", 2.3, "entity.item.pickup", 0, 0.9, 0.3)
sv("s5", 2.35, "entity.player.levelup", 0, 1.0, 0.16)
sv("s5", 3.95, "entity.villager.yes", 0, 1.0, 0.5)
# 6: what next?
sf("s6", 0.1, A.sfx_pop(420, 900), 0.5)
sf("s6", 0.15, A.sfx_sparkle(1175, 6, 0.07), 0.15)
for i, dt in enumerate((1.9, 2.5, 3.1)):
    sv("s6", dt, "block.note_block.pling", 0, 1.0 + 0.12 * i, 0.08)
sv("s6", 3.45, "ui.button.click", 0, 1.0, 0.4)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "christmas_bells.mp3"), total + 0.6, start=4, fade_in=0.2, fade_out=1.2)
music *= 0.034 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
mx.masking_report(cues, 0.8)
raw = mx.render(duck=0.65, duck_sfx=0.8)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, audio ok")
