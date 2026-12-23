"""Episode 251: Christmas morning. Music carries it; few lines, Minecraft sounds for everything that moves."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQ = [{"id": "s1", "pause": 7.0}, {"id": "s2", "pause": 7.9}, {"id": "s3", "pause": 10.8}, {"id": "s4", "pause": 5.5}, {"id": "s5", "pause": 14.2},
       {"id": "vyawn", "voice": "voice/yawn.mp3", "over": "s2", "offset": 2.95}, {"id": "vwake", "voice": "voice/xmas.mp3", "over": "s2", "offset": 4.3},
       {"id": "vmmm", "voice": "voice/mmm.mp3", "over": "s3", "offset": 8.75}, {"id": "vmerry", "voice": "voice/merry.mp3", "over": "s5", "offset": 6.2}]
cues, total, clips = A.build_timeline(HERE, SEQ)
A.write_timeline(HERE, cues, total, {})
mx = A.Mixer(total)
mx.add_voice(clips)


def sv(cue, dt, ev, idx=0, pitch=1.0, gain=1.0):
    mx.add_sfx(A.vanilla(ev, idx, pitch, 1.0, 3.0), cues[cue]["start"] + dt, gain * 0.9)


def sf(cue, dt, x, gain=1.0):
    mx.add_sfx(x, cues[cue]["start"] + dt, gain * 0.5)


def steps(cue, t0, t1, ev, every, gain, n):
    for i, dt in enumerate(np.arange(t0, t1, every)):
        sv(cue, float(dt), ev, i % n, 1.0, gain)


# 1: flight over the village, the church bell far away
for dt, g in ((0.7, 0.22), (2.9, 0.28), (5.1, 0.3)):
    sv("s1", dt, "block.bell.use", 0, 0.62, g)
sf("s1", 0.55, A.sfx_sparkle(1568, 7, 0.08), 0.35)
sf("s1", 6.55, A.sfx_whoosh(0.55, 300, 2600, rising=True), 0.55)
# 2: waking up
sv("s2", 1.25, "block.bell.use", 0, 1.05, 0.55)
sv("s2", 1.8, "block.bell.use", 1, 0.84, 0.5)
sv("s2", 2.25, "item.armor.equip_leather", 0, 0.9, 0.8)
sv("s2", 5.25, "item.armor.equip_leather", 2, 1.1, 0.9)
sv("s2", 5.85, "block.wood.step", 1, 0.8, 1.0)
sv("s2", 6.45, "item.armor.equip_leather", 4, 1.25, 0.8)
sf("s2", 6.5, A.sfx_pop(900, 380), 0.45)
steps("s2", 6.75, 7.9, "block.wood.step", 0.3, 0.45, 6)
# 3: coffee
steps("s3", 0.1, 1.4, "block.wood.step", 0.3, 0.4, 6)
rng = np.random.default_rng(5)
for dt in np.arange(1.7, 2.85, 0.045):
    sf("s3", float(dt + rng.random() * 0.02), A.sfx_tick(float(900 + rng.random() * 1500)), 0.14)
for i, dt in enumerate((3.0, 3.5, 4.0)):
    sv("s3", dt, "block.grindstone.use", i, 1.25, 0.55)
sv("s3", 5.15, "ui.button.click", 0, 1.0, 0.6)
sv("s3", 5.25, "block.brewing_stand.brew", 0, 1.0, 0.7)
sf("s3", 5.3, A.fft_filter(A.noise(1.6), 500, 3200) * A.adsr(int(1.6 * A.SR), a=0.25), 0.2)
sv("s3", 7.05, "entity.item.pickup", 0, 0.9, 0.55)
sv("s3", 8.0, "entity.generic.drink", 0, 1.0, 0.75)
sf("s3", 9.6, A.sfx_sparkle(1318, 6, 0.09), 0.35)
# 4: by the fire, the present
for i, dt in enumerate(np.arange(0.0, 5.4, 0.45)):
    sv("s4", float(dt), "block.campfire.crackle", i % 6, 1.0, 0.75)
steps("s4", 0.15, 1.3, "block.wood.step", 0.3, 0.4, 6)
for i, dt in enumerate((1.65, 1.95, 2.25)):
    sv("s4", dt, "block.wood.step", i, 1.5, 0.7)
sf("s4", 2.55, A.sfx_pop(520, 1100), 0.9)
sf("s4", 2.6, A.sfx_sparkle(1568, 6, 0.05), 0.5)
sv("s4", 2.95, "entity.pig.ambient", 0, 1.45, 0.9)
sv("s4", 3.75, "entity.pig.ambient", 1, 1.5, 0.6)
sv("s4", 4.35, "block.wooden_door.open", 0, 1.0, 0.8)
steps("s4", 4.2, 5.4, "block.wood.step", 0.3, 0.4, 6)
# 5: outside, fireworks over the village
steps("s5", 0.75, 4.6, "block.snow.step", 0.33, 0.5, 4)
sv("s5", 2.3, "entity.villager.ambient", 0, 1.1, 0.35)
sv("s5", 3.6, "entity.villager.ambient", 1, 0.95, 0.3)
sv("s5", 5.9, "entity.pig.ambient", 2, 1.3, 0.6)
for i, t0 in enumerate((5.2, 6.0, 7.1, 8.4, 9.3, 10.4, 11.5, 12.6, 13.6)):
    sv("s5", t0 - 0.7, "entity.firework_rocket.launch", 0, 1.0 + 0.04 * (i % 3), 0.32)
    sv("s5", t0, "entity.firework_rocket.large_blast", 0, 0.9 + 0.08 * (i % 3), 0.28 if 6.0 <= t0 <= 8.6 else 0.42)
    sv("s5", t0 + 0.4, "entity.firework_rocket.twinkle", 0, 1.0, 0.18)
for dt in (4.9, 8.9, 11.0):
    sv("s5", dt, "block.bell.use", 0, 0.62, 0.2)
sv("s5", 11.6, "entity.player.levelup", 0, 1.0, 0.25)

music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "christmas_morning.mp3"), total + 0.6, start=0, fade_in=0.4, fade_out=1.8)
music *= 0.052 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
raw = mx.render(duck=0.45, duck_sfx=0.9)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, audio ok")
