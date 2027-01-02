"""Episode 298 (clean look). Voice sage (gpt_4o_mini_tts)."""
import json
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {k: v["text"] for k, v in json.loads((HERE / "voice_lines.json").read_text()).items()}
SEQ = [{"id": "open", "pause": 0.2}, {"id": "m0", "voice": "voice/m0.mp3", "gap": 0.4}, {"id": "m1", "voice": "voice/m1.mp3", "gap": 1.5}]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub):
    s0, s1 = cues[cid]["speech"]
    return s0 + (s1 - s0) * TXT[cid].index(sub) / len(TXT[cid])


c = lambda s: wp("m0", s)  # noqa: E731
P = [b for a, b in cues["m0"]["pauses"]]
after = lambda x: min(P, key=lambda p: abs(p - x))  # noqa: E731  (real pause ends, measured on the audio)
E = dict(add=after(2.73), sum=after(5.2), sq=after(6.18), res=after(7.05), q=cues["m1"]["speech"][0] - 0.1)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


def chime(i, t, g=0.09, pitch=1.0):
    mx.add_sfx(A.vanilla("block.amethyst_block.chime", i % 4, pitch, 1.0, 0.6), t, g)


sfx(A.sfx_pop(560, 250), 0.15, 0.4)
for i in range(4):
    sfx(A.sfx_pop(420 + 80 * i, 220), E["add"] + 0.1 + i * 0.4, 0.35)
sfx(A.sfx_ding(880, 1.0), E["sum"], 0.25)
sfx(A.sfx_whoosh(1.4, 300, 2600, rising=True), E["sq"] + 0.1, 0.25)
for i in range(8):
    chime(i, E["sq"] + 0.15 + i * 0.17, 0.06, 0.9 + 0.06 * i)
sfx(A.sfx_ding(1175, 1.0), E["res"], 0.35)
sfx(A.sfx_xp(), E["res"] + 0.15, 0.25)
sfx(A.sfx_pop(600, 250), E["q"], 0.3)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "lofi_think.mp3"), total + 0.6, start=35)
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
