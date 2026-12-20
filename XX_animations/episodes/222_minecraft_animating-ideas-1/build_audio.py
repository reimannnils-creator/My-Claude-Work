"""Episode 222_minecraft_animating-ideas-1 (Minecraft stickman): "Animating your ideas" format. Claude Hub voice (spark)."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "a0": "Animating your Minecraft ideas!",
    "i1": "Creepers should knock first.",
    "r1": "At least he knocked.",
    "i2": "Endermen should say sorry when you look at them.",
    "r2": "Aww. It's okay, buddy.",
    "i3": "Villagers should go on strike.",
    "r3": "But I need bread!",
    "i4": "Torches should be hot.",
    "r4": "Ow! Ow! Ow! Why is it hot?!",
    "i5": "Pigs should oink when you eat porkchops.",
    "r5": "I'm sorry, Kevin.",
    "i6": "Snow golems should melt when you hug them.",
    "r6": "I'm so sorry!",
    "i7": "Beds should have a snooze button.",
    "r7": "Five more minutes.",
    "z0": "Drop your Christmas ideas in the comments for the next part!",
}
SEQ = [{"id": "open", "pause": 0.15}]
SEQ.append({"id": "a0", "voice": "voice/a0.mp3", "gap": 0.35})
SEQ.append({"id": "i1", "voice": "voice/i1.mp3", "gap": 1.0})
SEQ.append({"id": "r1", "voice": "voice/r1.mp3", "gap": 2.0})
SEQ.append({"id": "i2", "voice": "voice/i2.mp3", "gap": 1.0})
SEQ.append({"id": "r2", "voice": "voice/r2.mp3", "gap": 2.0})
SEQ.append({"id": "i3", "voice": "voice/i3.mp3", "gap": 1.0})
SEQ.append({"id": "r3", "voice": "voice/r3.mp3", "gap": 2.0})
SEQ.append({"id": "i4", "voice": "voice/i4.mp3", "gap": 1.0})
SEQ.append({"id": "r4", "voice": "voice/r4.mp3", "gap": 2.0})
SEQ.append({"id": "i5", "voice": "voice/i5.mp3", "gap": 1.0})
SEQ.append({"id": "r5", "voice": "voice/r5.mp3", "gap": 2.0})
SEQ.append({"id": "i6", "voice": "voice/i6.mp3", "gap": 1.0})
SEQ.append({"id": "r6", "voice": "voice/r6.mp3", "gap": 2.0})
SEQ.append({"id": "i7", "voice": "voice/i7.mp3", "gap": 1.0})
SEQ.append({"id": "r7", "voice": "voice/r7.mp3", "gap": 2.0})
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


for k in ["i1", "i2", "i3", "i4", "i5", "i6", "i7"]:
    sfx(A.sfx_whoosh(0.3, 500, 2200, rising=True), S0(k) - 0.28, 0.35)
    sfx(A.sfx_pop(520, 150), S0(k) + 0.9, 0.22)
sfx(A.sfx_whoosh(0.3, 500, 2200, rising=True), S0("z0") - 0.3, 0.3)
music = A.music_minecraft(total + 0.6, bpm=104, seed=222)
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
