"""Episode 287 (clean look). Voice sage (gpt_4o_mini_tts)."""
import json
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {k: v["text"] for k, v in json.loads((HERE / "voice_lines.json").read_text()).items()}
SEQ = [{"id": "open", "pause": 0.2}, {"id": "n0", "voice": "voice/n0.mp3", "gap": 0.4}, {"id": "n1", "voice": "voice/n1.mp3", "gap": 1.6}]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub):
    s0, s1 = cues[cid]["speech"]
    return s0 + (s1 - s0) * TXT[cid].index(sub) / len(TXT[cid])


c = lambda s: wp("n0", s)  # noqa: E731
E = dict(c=[c("one cubed") - 0.1, c("two cubed") - 0.1, c("three cubed") - 0.1, c("four cubed") - 0.1], fit=c("They fit") - 0.1, ten=c("Ten by") - 0.05, sum=c("And ten is") - 0.05, q=cues["n1"]["speech"][0] - 0.1)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


for i, t in enumerate(E["c"]):
    sfx(A.sfx_pop(500 + 140 * i, 250), t, 0.45)
for i in range(4):
    mx.add_sfx(A.vanilla("block.amethyst_block.chime", i, 1.0 + 0.1 * i, 1.0, 0.6), E["fit"] + 0.3 + i * 0.35, 0.10)
sfx(A.sfx_ding(1175, 1.0), E["ten"], 0.3)
sfx(A.sfx_xp(), E["sum"], 0.25)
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
