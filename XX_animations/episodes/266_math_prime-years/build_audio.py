"""Episode 266 (clean look): prime years 2027 and 2029. Voice sage (gpt_4o_mini_tts)."""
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


E = dict(even=wp("x0", "Cross out"), f21=wp("x0", "forty-three"), f23=wp("x0", "seven times"), f25=wp("x0", "forty-five"),
         left=wp("x0", "twenty twenty-seven"), q=wp("x1", "So what"), cta=wp("x1", "Comment"))
E["gap"] = wp("x0", "twenty twenty-nine!") - E["left"]
E["twins"] = E["left"] + E["gap"] + 0.6
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
for i in range(10):
    sfx(A.sfx_tick(900 + 60 * i), 0.1 + i * 0.05, 0.3)
for i in range(5):
    sfx(A.sfx_pop(500 + 60 * i, 200), E["even"] + i * 0.12, 0.25)
for i, k in enumerate(("f21", "f23", "f25")):
    sfx(A.sfx_pop(620 + 80 * i, 250), E[k], 0.3)
sfx(A.sfx_ding(988, 0.9), E["left"], 0.35)
sfx(A.sfx_ding(1175, 0.9), E["left"] + E["gap"], 0.35)
sfx(A.sfx_xp(), E["twins"], 0.35)
sfx(A.sfx_whoosh(0.4, 500, 1800, rising=True), E["q"] - 0.15, 0.2)
sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "lofi_think.mp3"), total + 0.6, start=6)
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
