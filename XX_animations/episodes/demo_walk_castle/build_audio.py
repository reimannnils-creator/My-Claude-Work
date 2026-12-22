"""Demo: footsteps matched to the walk cycle, throw, lava splash."""
import pathlib, sys
import numpy as np
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402
total = 10.8
A.write_timeline(HERE, {}, total, {})
mx = A.Mixer(total)
L_LEG = 1.8 * (0.0)  # steps are computed from the same travel curve as the picture
def travel(t, t0, t1, ramp=.35):
    T = t1 - t0; v = 1 / (T - ramp); u = t - t0
    if u <= 0: return 0.0
    if u >= T: return 1.0
    if u < ramp: return v * u * u / (2 * ramp)
    if u > T - ramp: return 1 - v * (T - u) ** 2 / (2 * ramp)
    return v * (u - ramp / 2)
CYCLE = float(sys.argv[1]) if len(sys.argv) > 1 else 1.45
d1 = float(np.hypot(2.7, .4)); d2 = float(np.hypot(4.3, 1.2))
last = 0; i = 0
for k in range(int(total * 200)):
    t = k / 200
    dist = travel(t, .2, 3.4) * d1 + travel(t, 7.4, 10.4) * d2
    step = int((dist / CYCLE) * 2 + .5)
    if step != last:
        mx.add_sfx(A.vanilla("block.grass.step", i % 6), t, .9); last = step; i += 1
mx.add_sfx(A.sfx_whoosh(0.35, 400, 1800, rising=True), 4.55, .25)
mx.add_sfx(A.vanilla("item.bucket.empty_lava"), 5.7, .9)
mx.add_sfx(A.vanilla("block.lava.extinguish"), 5.8, .7)
for t0 in (6.4, 7.6, 9.0): mx.add_sfx(A.vanilla("block.lava.pop"), t0, .6)
mx.add_sfx(A.vanilla("entity.player.levelup"), 6.0, .35)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "sandbox_dream.mp3"), total + 0.6, start=5)
music *= 0.03 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
raw = mx.render(duck=0.8, duck_sfx=1.0)
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print("audio ok")
