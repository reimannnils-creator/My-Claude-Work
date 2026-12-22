"""Episode 235_minecraft_animating-ideas-4: Animating your Minecraft ideas (silent action beats + vanilla sounds, short character voice)."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQ = [{"id": "open", "pause": 0.15}, {"id": "a0", "voice": "voice/a0.mp3", "gap": 0.0}]
SEQ.append({"id": "i1", "voice": "voice/i1.mp3", "gap": 0.25})
SEQ.append({"id": "r1", "voice": "voice/r1.mp3", "gap": 1.1})
SEQ.append({"id": "i2", "voice": "voice/i2.mp3", "gap": 0.25})
SEQ.append({"id": "r2", "voice": "voice/r2.mp3", "gap": 1.1})
SEQ.append({"id": "i3", "voice": "voice/i3.mp3", "gap": 0.25})
SEQ.append({"id": "r3", "voice": "voice/r3.mp3", "gap": 1.1})
SEQ.append({"id": "z0", "voice": "voice/z0.mp3", "gap": 0.0})
SEQ += [{"id": "end", "pause": 3.2}]

cues, total, clips = A.build_timeline(HERE, SEQ)
A.write_timeline(HERE, cues, total, dict(cmt=cues["z0"]["start"]))
mx = A.Mixer(total)
mx.add_voice(clips)


def sv(cue, dt, ev, idx=0, pitch=1.0, gain=1.0):
    mx.add_sfx(A.vanilla(ev, idx, pitch, 1.0, 3.0), cues[cue]["start"] + dt, gain * 0.9)


def sf(cue, dt, x, gain=1.0):
    mx.add_sfx(x, cues[cue]["start"] + dt, gain * 0.5)


sf("a0", 0.0, A.sfx_whoosh(0.3, 500, 2200, rising=True), 0.5)
sv('i1', 1.9, 'entity.player.hurt_drown', 0, 1.0, 0.6)
sf('i1', 2.3, A.sfx_thud(0.3, 90, 40), 1.0)
sf('i1', 2.8, A.sfx_thud(0.3, 90, 40), 1.0)
sf('i1', 3.2, A.sfx_thud(0.3, 90, 40), 1.2)
sv('i1', 3.4, 'entity.player.breath', 0, 1.0, 1.0)
sv('i1', 3.6, 'entity.experience_orb.pickup', 0, 1.0, 0.9)
sv('i2', 0.5, 'entity.generic.drink', 0, 1.0, 0.8)
sv('i2', 1.3, 'entity.generic.drink', 1, 1.0, 0.8)
sv('i2', 2.3, 'block.wood.place', 0, 1.0, 0.9)
sv('i2', 2.6, 'block.wood.place', 1, 1.0, 0.9)
sv('i2', 2.8, 'block.wood.place', 2, 1.0, 0.9)
sv('i2', 3.0, 'block.wood.place', 3, 1.0, 0.9)
sv('i2', 3.15, 'block.wood.place', 0, 0.9, 0.9)
sv('i2', 3.3, 'entity.player.hurt', 0, 1.0, 1.0)
sv('i2', 3.7, 'block.stone.hit', 0, 1.0, 0.6)
sv('i3', 0.4, 'item.armor.equip_iron', 0, 0.9, 1.0)
sv('i3', 1.1, 'item.armor.equip_iron', 0, 0.8, 1.0)
sv('i3', 1.6, 'block.amethyst_block.chime', 0, 1.0, 0.8)
sv('i3', 3.0, 'block.anvil.land', 0, 1.0, 1.0)

# walk-in footsteps and a whoosh on every change of place
for _c in ("i1", "i2", "i3"):
    for _i, _dt in enumerate((0.05, 0.27, 0.49, 0.71)):
        sv(_c, _dt, "block.grass.step", _i, 1.0, 0.45)
    sf(_c, -0.25, A.sfx_whoosh(0.3, 500, 2200, rising=True), 0.4)
for _i, _dt in enumerate((0.1, 0.34, 0.58, 0.82)):
    sv("z0", _dt, "block.grass.step", _i, 1.0, 0.4)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "comedy_bounce.mp3"), total + 0.6, start=10)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
raw = mx.render(duck=0.5, duck_sfx=0.9)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, audio ok")
