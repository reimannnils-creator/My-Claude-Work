"""Episode 294 (clean look). Voice sage (gpt_4o_mini_tts)."""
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
E = dict(lines=c("twenty-one") - 0.25, cross=c("plus thirty-five") - 0.05, one=c("plus one") - 0.05, pieces=c("Fifty-seven") - 0.05, q=cues["m1"]["speech"][0] - 0.1)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


def chime(i, t, g=0.09, pitch=1.0):
    mx.add_sfx(A.vanilla("block.amethyst_block.chime", i % 4, pitch, 1.0, 0.6), t, g)


sfx(A.sfx_whoosh(0.8, 400, 1600, rising=True), 0.2, 0.25)
for i in range(7):
    sfx(A.sfx_pop(420 + 60 * i, 200), E["lines"] + i * 0.165, 0.25)
for i in range(8):
    chime(i, E["cross"] + i * 0.145, 0.07, 1.0 + 0.06 * i)
sfx(A.sfx_pop(900, 300), E["one"], 0.4)
sfx(A.sfx_whoosh(1.2, 300, 2600, rising=True), E["pieces"] - 0.3, 0.25)
sfx(A.sfx_ding(1175, 1.0), E["pieces"] + 0.9, 0.35)
sfx(A.sfx_xp(), E["q"], 0.2)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "lofi_think.mp3"), total + 0.6, start=40)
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
