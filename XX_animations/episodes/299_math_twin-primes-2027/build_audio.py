"""Episode 299 (clean look). Voice sage (gpt_4o_mini_tts)."""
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
E = {"is": c("is a prime") - 0.05, "twin": wp("m0", "Twenty twenty-nine") - 0.05, "mid": c("Only one") - 0.05, "pair": c("twin prime pair") - 0.1, "q": cues["m1"]["speech"][0] - 0.1}
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


def chime(i, t, g=0.09, pitch=1.0):
    mx.add_sfx(A.vanilla("block.amethyst_block.chime", i % 4, pitch, 1.0, 0.6), t, g)


for i in range(12):
    sfx(A.sfx_pop(380 + 40 * i, 160), 0.05 + i * 0.06, 0.18)
sfx(A.sfx_ding(880, 1.0), E["is"], 0.3)
sfx(A.sfx_whoosh(0.9, 2200, 500, rising=False), E["is"] + 0.5, 0.2)
sfx(A.sfx_ding(1175, 1.0), E["twin"], 0.35)
chime(1, E["mid"], 0.12, 1.1)
sfx(A.sfx_xp(), E["pair"], 0.3)
sfx(A.sfx_pop(600, 250), E["q"], 0.3)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "lofi_think.mp3"), total + 0.6, start=45)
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
