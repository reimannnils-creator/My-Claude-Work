"""Episode 220_minecraft_animating-christmas-ideas-2 (Minecraft stickman): "Animating your ideas" format. Claude Hub voice (spark)."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "a0": "Animating your Christmas Minecraft ideas, part two!",
    "y1": "Frost Walker should turn lava into candy canes.",
    "y2": "Santa Steve should climb down chimneys.",
    "y3": "Hot chocolate should give Speed Two.",
    "y4": "You should be able to make snow angels.",
    "y5": "Endermen should steal your presents.",
    "z0": "Want to see your idea? Drop it in the comments!",
}
SEQ = [{"id": "open", "pause": 0.15}]
SEQ.append({"id": "a0", "voice": "voice/a0.mp3", "gap": 0.35})
SEQ.append({"id": "y1", "voice": "voice/y1.mp3", "gap": 1.3})
SEQ.append({"id": "y2", "voice": "voice/y2.mp3", "gap": 1.4})
SEQ.append({"id": "y3", "voice": "voice/y3.mp3", "gap": 1.35})
SEQ.append({"id": "y4", "voice": "voice/y4.mp3", "gap": 1.4})
SEQ.append({"id": "y5", "voice": "voice/y5.mp3", "gap": 1.3})
SEQ.append({"id": "z0", "voice": "voice/z0.mp3", "gap": 0})
SEQ += [{"id": "end", "pause": 3.2}]
cues, total, clips = A.build_timeline(HERE, SEQ)
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
E = dict(cmt=S0("z0") + 1.0)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.3):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.6 * (1.0 if free(t) else 0.3))


for k in ["y1", "y2", "y3", "y4", "y5"]:
    sfx(A.sfx_whoosh(0.3, 500, 2200, rising=True), S0(k) - 0.28, 0.35)
    sfx(A.sfx_pop(520, 150), S0(k) + 0.9, 0.22)
sfx(A.sfx_whoosh(0.3, 500, 2200, rising=True), S0("z0") - 0.3, 0.3)
music = A.music_minecraft(total + 0.6, bpm=104, seed=220)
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
