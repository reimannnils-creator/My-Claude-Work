"""Episode 277 (clean look): 45 clinks at midnight. Voice sage (gpt_4o_mini_tts)."""
import json
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {k: v["text"] for k, v in json.loads((HERE / "voice_lines.json").read_text()).items()}
SEQ = [{"id": "open", "pause": 0.2}, {"id": "x0", "voice": "voice/x0.mp3", "gap": 0.4}, {"id": "x1", "voice": "voice/x1.mp3", "gap": 1.6}]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub):
    s0, s1 = cues[cid]["speech"]
    return s0 + (s1 - s0) * TXT[cid].index(sub) / len(TXT[cid])


w = [wp("x0", "nine times") - 0.15, wp("x0", "eight new") - 0.15] + [wp("x0", k) for k in ("seven,", "six,", "five,", "four,", "three,", "two,", "one. Add")]
w.append(wp("x0", "Add them") - 0.05)
E = dict(w=w, sum=wp("x0", "forty-five"), q=cues["x1"]["speech"][0] - 0.1, cta=wp("x1", "Comment"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


for i in range(10):
    sfx(A.sfx_pop(500 + 50 * i, 250), 0.05 + i * 0.06, 0.3)
n = 0
while 0.95 + (n + 1) * 0.4 < w[0] - 0.1:                       # the pairs that clink while the rule is explained
    mx.add_sfx(A.vanilla("block.amethyst_block.chime", n, 1.2, 1.0, 0.6), 1.15 + n * 0.4, 0.12)
    n += 1
k = 0
for i in range(9):                                             # one glass chime per clink
    for j in range(9 - i):
        mx.add_sfx(A.vanilla("block.amethyst_block.chime", k, 1.0 + 0.05 * (k % 9), 1.0, 0.6), w[i] + (w[i + 1] - w[i]) * 0.8 * j / (9 - i), 0.10)
        k += 1
sfx(A.sfx_ding(1175, 1.0), E["sum"], 0.4)
sfx(A.sfx_xp(), E["sum"] + 0.1, 0.4)
for ev, d, g in (("entity.firework_rocket.blast", 0.5, 0.5), ("entity.firework_rocket.blast", 0.8, 0.45), ("entity.firework_rocket.twinkle", 1.2, 0.35)):
    mx.add_sfx(A.vanilla(ev, 0, 1.0, 1.0, 2.5), E["sum"] + d, g * 0.5)
sfx(A.sfx_whoosh(0.5, 500, 2000, rising=True), E["q"], 0.25)
sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "lofi_think.mp3"), total + 0.6, start=22)
music *= 0.022 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
mx.masking_report(cues, 0.9)
raw = mx.render(duck=0.5, duck_sfx=0.9)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, audio ok")
