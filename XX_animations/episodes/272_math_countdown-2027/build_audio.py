"""Episode 272 (clean look): countdown 10..1 makes 2027. Voice sage (gpt_4o_mini_tts)."""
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


W = {10 - i: wp("x0", w) for i, w in enumerate(("ten to", "Nine", "eight times", "seven is", "Six", "five, plus", "four, minus", "three, plus", "two is", "one:"))}
E = dict(build=wp("x0", "and you get") + 0.35, w=W, r504=wp("x0", "five hundred"), r4=wp("x0", "four. Multiply"), mul=wp("x0", "Multiply") + 0.05,
         p10=wp("x0", "Plus ten") + 0.05, p1=wp("x0", "plus one"), q=wp("x1", "Can you") - 0.1, cta=wp("x1", "Comment"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


for i in range(10):
    sfx(A.sfx_tick(700 + 80 * i), 0.05 + i * 0.11, 0.45)
sfx(A.sfx_whoosh(0.7, 300, 1800, rising=True), E["build"], 0.3)
for n in range(9, 1, -1):
    sfx(A.sfx_pop(480 + 40 * (10 - n), 200), W[n], 0.25)
sfx(A.sfx_ding(784, 0.9), E["r504"], 0.35)
sfx(A.sfx_ding(880, 0.9), E["r4"] + 0.1, 0.35)
for i in range(8):
    sfx(A.sfx_tick(900 + 90 * i), E["mul"] + 0.35 + i * 0.08, 0.35)
sfx(A.sfx_hit(1.0), E["p10"] + 0.3, 0.3)
sfx(A.sfx_hit(1.2), E["p1"] + 0.3, 0.45)
sfx(A.sfx_xp(), E["p1"] + 0.35, 0.4)
for ev, d, g in (("entity.firework_rocket.blast", 0.35, 0.6), ("entity.firework_rocket.blast", 0.95, 0.5), ("entity.firework_rocket.large_blast", 1.5, 0.5), ("entity.firework_rocket.twinkle", 1.9, 0.4)):
    mx.add_sfx(A.vanilla(ev, 0, 1.0, 1.0, 2.5), E["p1"] + 0.3 + d, g * 0.6)
sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "lofi_think.mp3"), total + 0.6, start=14)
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
