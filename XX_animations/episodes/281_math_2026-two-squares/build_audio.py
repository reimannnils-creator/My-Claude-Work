"""Episode 281 (clean look): 2026 = 45 squared plus 1. Voice sage (gpt_4o_mini_tts)."""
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


E = dict(full=wp("x0", "forty-five by") + 0.3, one=wp("x0", "just one") - 0.1, sum=wp("x0", "there it is"), q=cues["x1"]["speech"][0] - 0.1)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


for d in range(0, 45, 3):                                      # the square grows ring by ring
    mx.add_sfx(A.vanilla("block.amethyst_block.chime", d, 0.9 + d / 60, 1.0, 0.5), 0.15 + (E["full"] - 0.15) * (d / 45) ** 0.8, 0.07)
sfx(A.sfx_whoosh(0.5, 500, 2200, rising=True), E["full"], 0.25)
sfx(A.sfx_pop(900, 300), E["one"] + 0.45, 0.6)
sfx(A.sfx_ding(1175, 1.0), E["sum"], 0.4)
for ev, d, g in (("entity.firework_rocket.blast", 0.3, 0.45), ("entity.firework_rocket.blast", 0.65, 0.4), ("entity.firework_rocket.twinkle", 1.0, 0.3)):
    mx.add_sfx(A.vanilla(ev, 0, 1.0, 1.0, 2.0), E["sum"] + d, g * 0.45)
sfx(A.sfx_whoosh(0.5, 500, 2000, rising=True), E["q"], 0.25)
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
