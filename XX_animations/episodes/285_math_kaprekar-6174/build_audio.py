"""Episode 285 (clean look). Voice sage (gpt_4o_mini_tts)."""
import json
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {k: v["text"] for k, v in json.loads((HERE / "voice_lines.json").read_text()).items()}
SEQ = [{"id": "open", "pause": 0.2}, {"id": "y0", "voice": "voice/y0.mp3", "gap": 0.4}, {"id": "y1", "voice": "voice/y1.mp3", "gap": 1.6}]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub):
    s0, s1 = cues[cid]["speech"]
    return s0 + (s1 - s0) * TXT[cid].index(sub) / len(TXT[cid])


c = lambda s: wp("y0", s)  # noqa: E731
E = dict(pick=c("three, five") - 0.1, s1=c("Biggest") - 0.1, s2=c("Do it") - 0.1, s3=c("And again") - 0.1, gold=c("Six thousand") - 0.05, q=cues["y1"]["speech"][0] - 0.1)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


for i in range(4):
    sfx(A.sfx_pop(500 + 120 * i, 250), E["pick"] + i * 0.22, 0.4)
for k in ("s1", "s2", "s3"):
    sfx(A.sfx_whoosh(0.35, 600, 1800, rising=True), E[k], 0.18)
sfx(A.sfx_ding(1175, 1.0), E["gold"], 0.35)
for ev, d, g in (("entity.firework_rocket.blast", 0.6, 0.4), ("entity.firework_rocket.twinkle", 1.2, 0.3)):
    mx.add_sfx(A.vanilla(ev, 0, 1.0, 1.0, 2.0), E["gold"] + d, g * 0.4)
sfx(A.sfx_whoosh(0.5, 500, 2000, rising=True), E["q"], 0.2)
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
