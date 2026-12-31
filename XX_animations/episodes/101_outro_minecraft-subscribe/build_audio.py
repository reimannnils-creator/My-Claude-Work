"""Subscribe outro (~3-4 s), appended to finished shorts with ffmpeg (see youtube/append_outro.sh). Owner wish 26.11.: every video today asks for a subscription."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

cues, total, clips = A.build_timeline(HERE, [{"id": "open", "pause": 0.1}, {"id": "o1", "voice": "voice/o1.mp3", "gap": 0.7}])
s = cues["o1"]["start"]; e = cues["o1"]["end"]
E = dict(press=e - 0.45, done=e - 0.25)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)
mx.add_sfx(A.sfx_tick(2200), E["press"], 0.25)
mx.add_sfx(A.sfx_ding(1568, 0.8), E["done"], 0.3)
music = A.music_minecraft(total + 0.6, bpm=110, seed=101) if "minecraft" in HERE.name else A.music_math(total + 0.6, bpm=80, seed=102)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
mx.masking_report(cues, 0.8)
raw = mx.render(duck=0.55, duck_sfx=0.8)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, audio ok")
