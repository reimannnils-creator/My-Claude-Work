"""Episode 286 (clean look). Voice sage (gpt_4o_mini_tts)."""
import json
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {k: v["text"] for k, v in json.loads((HERE / "voice_lines.json").read_text()).items()}
SEQ = [{"id": "open", "pause": 0.2}, {"id": "m0", "voice": "voice/m0.mp3", "gap": 0.4}, {"id": "m1", "voice": "voice/m1.mp3", "gap": 1.6}]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub):
    s0, s1 = cues[cid]["speech"]
    return s0 + (s1 - s0) * TXT[cid].index(sub) / len(TXT[cid])


c = lambda s: wp("m0", s)  # noqa: E731
E = dict(d=[c("Two dots") - 0.1, c("Three dots") - 0.1, c("Four dots") - 0.1, c("Five dots") - 0.1, c("So six") - 0.1], ask=c("thirty-two") - 0.1, no=cues["m1"]["speech"][0] - 0.05, q=wp("m1", "And with") - 0.1)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


for i, t in enumerate(E["d"]):
    sfx(A.sfx_pop(500 + 110 * i, 250), t, 0.4)
    mx.add_sfx(A.vanilla("block.amethyst_block.chime", i, 1.0 + 0.08 * i, 1.0, 0.6), t + 0.25, 0.08)
sfx(A.sfx_fail_horn(), E["no"] + 0.05, 0.12)
sfx(A.sfx_ding(1175, 1.0), E["no"] + 0.5, 0.25)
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
