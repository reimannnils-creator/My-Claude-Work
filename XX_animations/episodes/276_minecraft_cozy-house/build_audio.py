"""Episode 276: a cozy house for two commenters. Voice coral, few lines, block sounds carry the building part."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQ = [{"id": "open", "pause": 0.1}, {"id": "a0", "voice": "voice/a0.mp3", "gap": 0.2}, {"id": "c1", "voice": "voice/c1.mp3", "gap": 0.0}, {"id": "build", "pause": 5.0},
       {"id": "f1", "voice": "voice/f1.mp3", "gap": 1.1}, {"id": "g1", "voice": "voice/g1.mp3", "gap": 0.7}, {"id": "z0", "voice": "voice/z0.mp3", "gap": 1.0}]
cues, total, clips = A.build_timeline(HERE, SEQ)


def fr(cid, f):
    s0, s1 = cues[cid]["speech"]
    return s0 + (s1 - s0) * f


b0 = fr("c1", 0.86)
b3 = cues["f1"]["start"] - 0.55
E = dict(b0=b0, b1=b0 + 0.4 * (b3 - b0), b2=b0 + 0.82 * (b3 - b0), b3=b3, fire=fr("f1", 0.72), g0=cues["g1"]["start"] - 0.55,
         bed1=fr("g1", 0.33), bed2=fr("g1", 0.5), wait=fr("g1", 0.7), sleep=fr("g1", 0.8))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sv(t, ev, idx=0, pitch=1.0, gain=1.0, dur=2.5):
    mx.add_sfx(A.vanilla(ev, idx, pitch, 1.0, dur), t, gain * 0.9)


def sf(t, x, gain=1.0):
    mx.add_sfx(x, t, gain * 0.5)


sf(0.05, A.sfx_pop(900, 300), 0.3)
n = 46
for i in range(n):
    u = i / n
    sv(E["b0"] + (E["b3"] - E["b0"]) * u + 0.12, "block.wood.place" if i % 4 else "block.stone.place", i, 0.85 + 0.35 * u, 0.4)
sf(E["b3"] - 0.1, A.sfx_ding(988, 0.9), 0.35)
sv(E["b3"] + 0.05, "block.wooden_door.open", 0, 1.0, 0.5)
sv(E["fire"], "item.flintandsteel.use", 0, 1.0, 0.8)
sv(E["fire"] + 0.1, "block.fire.ambient", 0, 1.0, 0.35, 3.0)
sv(E["fire"] + 0.5, "block.campfire.crackle", 1, 1.0, 0.7)
for i in range(6):
    sv(E["g0"] + 0.15 + i * 0.17, "block.wood.step", i, 1.0, 0.35)
sv(E["g0"] + 1.4, "block.wool.place", 0, 1.0, 0.6)
sv(E["g0"] + 1.75, "block.wool.place", 1, 1.1, 0.6)
for i in range(5):
    sv(E["g0"] + 1.2 + i * 1.3, "block.campfire.crackle", i, 1.0, 0.3)
sf(E["wait"], A.sfx_fail_horn(), 0.18)
sv(cues["z0"]["start"], "block.wooden_door.close", 0, 1.0, 0.3)
for i in range(3):
    sv(cues["z0"]["start"] + 0.15 + i * 0.2, "block.snow.step", i, 1.0, 0.2)
sf(cues["z0"]["speech"][0] + 0.8, A.sfx_pop(900, 300), 0.4)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "christmas_morning.mp3"), total + 0.6, start=30)
music *= 0.024 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
mx.masking_report(cues, 0.9)
raw = mx.render(duck=0.5, duck_sfx=0.75)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, audio ok")
