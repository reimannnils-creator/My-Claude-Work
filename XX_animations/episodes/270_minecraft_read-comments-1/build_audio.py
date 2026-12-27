"""Episode 270: the figure reads real comments and acts them out. Voice coral (gpt_4o_mini_tts), sped up."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQ = [{"id": "s0", "pause": 2.15}, {"id": "s1", "pause": 9.4}, {"id": "s2", "pause": 9.7}, {"id": "s3", "pause": 8.6}, {"id": "s4", "pause": 5.6}, {"id": "s5", "pause": 3.3}]
SEQ += [{"id": i, "voice": f"voice/{i}.mp3", "over": over, "offset": off} for i, over, off in (
    ("a0", "s0", 0.08), ("c1", "s1", 0.15), ("r1", "s1", 6.55), ("c2", "s2", 0.15), ("r2", "s2", 7.1), ("c3", "s3", 0.15), ("r3", "s3", 5.25), ("c4", "s4", 0.15), ("z0", "s5", 0.25))]
cues, total, clips = A.build_timeline(HERE, SEQ)
A.write_timeline(HERE, cues, total, {})
mx = A.Mixer(total)
mx.add_voice(clips)


def sv(cue, dt, ev, idx=0, pitch=1.0, gain=1.0):
    mx.add_sfx(A.vanilla(ev, idx, pitch, 1.0, 2.5), cues[cue]["start"] + dt, gain * 0.9)


def sf(t, x, gain=1.0):
    mx.add_sfx(x, t, gain * 0.5)


def frac(cid, f):
    s0, s1 = cues[cid]["speech"]
    return s0 + (s1 - s0) * f


for i in range(6):
    sf(0.2 + i * 0.1, A.sfx_pop(500 + 60 * i, 200), 0.2)
for c in ("s1", "s2", "s3", "s4", "s5"):
    sf(cues[c]["start"] - 0.1, A.sfx_whoosh(0.3, 500, 2200, rising=True), 0.3)
# X-ray
sf(frac("c1", 0.8), A.sfx_pop(900, 300), 0.5)
sf(cues["c1"]["speech"][1] - 0.35, A.sfx_whoosh(0.7, 200, 2600, rising=True), 0.5)
sf(cues["c1"]["speech"][1], A.sfx_ding(1175, 0.8), 0.3)
# bedrock
for k in range(4):
    sv("s2", frac("c2", 0.55) - cues["s2"]["start"] + k * 0.3, "block.stone.hit", k % 3, 0.7, 0.45)
sf(frac("c2", 0.79), A.sfx_pop(700, 300), 0.4)
sf(frac("c2", 0.845), A.sfx_tick(2200), 0.6)
boom = frac("c2", 0.95)
x = A.vanilla("entity.generic.explode", 0, 0.8, 1.0, 1.2)
x[-int(0.5 * A.SR):] *= np.linspace(1.0, 0.0, int(0.5 * A.SR), dtype=np.float32)
sf(boom, x, 0.7)
sf(boom + 0.35, A.sfx_whoosh(1.0, 2400, 200, rising=False), 0.35)
sf(cues["s2"]["end"] - 0.9, A.sfx_whoosh(0.6, 300, 2600, rising=True), 0.35)
# presents
for i, f in enumerate((0.855, 0.91, 0.965)):
    sf(frac("c3", f) + 0.3, A.sfx_thud(0.25, 150 + 20 * i, 60), 0.45)
    sv("s3", frac("c3", f) + 0.3 - cues["s3"]["start"], "block.wool.place", i, 1.0 + i * 0.1, 0.5)
sf(cues["r3"]["speech"][0], A.sfx_sparkle(1175, 6, 0.07), 0.18)
# tower
yes = frac("c4", 0.56)
for i in range(5):
    sv("s4", yes - cues["s4"]["start"] + i * 0.11, "block.glass.break", i, 0.9 + 0.07 * i, 0.22)
sf(yes + 0.8, A.sfx_ding(988, 0.9), 0.25)
sf(cues["z0"]["speech"][0] + 0.9, A.sfx_pop(900, 300), 0.4)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "sandbox_dream.mp3"), total + 0.6, start=4)
music *= 0.022 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
mx.masking_report(cues, 0.9)
raw = mx.render(duck=0.5, duck_sfx=0.75)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, audio ok")
