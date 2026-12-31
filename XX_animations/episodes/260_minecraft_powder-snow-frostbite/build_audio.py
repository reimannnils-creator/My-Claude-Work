"""Episode 260: a zombie in powder snow turns into a Frostbite after 22 s (wiki: minecraft.wiki/w/Frostbite); leather armor stops it."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQ = [{"id": "open", "pause": 0.15}, {"id": "f0", "voice": "voice/f0.mp3", "gap": 0.0}, {"id": "count", "pause": 3.8},
       {"id": "f1", "voice": "voice/f1.mp3", "gap": 0.0}, {"id": "attack", "pause": 2.9}, {"id": "f2", "voice": "voice/f2.mp3", "gap": 0.0},
       {"id": "tip", "pause": 4.4}, {"id": "f3", "voice": "voice/f3.mp3", "gap": 0.1}, {"id": "end", "pause": 2.6}]
cues, total, clips = A.build_timeline(HERE, SEQ)
st = {k: v["start"] for k, v in cues.items()}
en = {k: v["end"] for k, v in cues.items()}
E = dict(sink=st["f0"] + 0.9, count=st["count"], conv=st["f1"], throw=st["attack"] + 0.15, hit=st["attack"] + 0.75,
         walk=st["attack"] + 1.0, melee=st["attack"] + 2.45, tip=st["tip"], cap=st["tip"] + 1.25, capon=st["tip"] + 1.75,
         count2=st["tip"] + 2.0, safe=en["tip"] - 0.1, end=en["f3"] + 0.1)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def free(t, pad=0.1):
    return not any(c["speech"][0] - pad < t < c["speech"][1] + pad for c in cues.values() if "speech" in c)


def sv(t, ev, idx=0, pitch=1.0, gain=1.0):
    mx.add_sfx(A.vanilla(ev, idx, pitch, 1.0, 2.5), t, gain * 0.9 * (1.0 if free(t) else 0.45))


def sf(t, x, gain=1.0):
    mx.add_sfx(x, t, gain * 0.5 * (1.0 if free(t) else 0.4))


sv(0.05, "entity.zombie.ambient", 0, 1.0, 0.8)
for i, dt in enumerate((0.35, 0.65)):
    sv(dt, "block.powder_snow.step", i, 1.0, 0.8)
sv(E["sink"], "block.powder_snow.break", 0, 0.9, 1.0)
n = 22
for k in range(n):
    sf(E["count"] + (E["conv"] - E["count"] - 0.15) * k / n, A.sfx_tick(900 + 40 * k), 0.45)
for k, dt in enumerate((0.6, 1.8, 3.0)):
    sv(E["count"] + dt, "entity.zombie.hurt", k, 0.8, 0.55)
sv(E["conv"] - 0.05, "entity.skeleton.converted_to_stray", 0, 1.0, 1.0)
sv(E["conv"] + 0.35, "entity.frostbite.ambient", 0, 1.0, 1.0)
sv(E["throw"], "entity.ice_ball.throw", 0, 1.0, 1.0)
sv(E["hit"], "entity.ice_ball.break", 0, 1.0, 1.0)
sv(E["hit"] + 0.05, "entity.player.hurt", 0, 1.0, 0.7)
for k in range(5):
    sv(E["walk"] + 0.25 * k, "entity.frostbite.step", k, 1.0, 0.8)
sv(E["melee"], "entity.player.attack.strong", 0, 1.0, 0.9)
sv(E["melee"] + 0.08, "block.powder_snow.break", 1, 1.3, 1.0)
sv(E["melee"] + 0.45, "entity.frostbite.ambient", 1, 1.0, 0.8)
sv(E["tip"] - 0.05, "block.glass.break", 0, 1.0, 0.9)
sv(E["tip"] + 0.15, "entity.zombie.ambient", 1, 1.0, 0.8)
sv(E["tip"] + 0.55, "block.powder_snow.step", 2, 1.0, 0.8)
sf(E["cap"], A.sfx_whoosh(0.45, 500, 1800, rising=True), 0.6)
sv(E["capon"], "item.armor.equip_leather", 0, 1.0, 1.0)
for k in range(11):
    sf(E["count2"] + (E["safe"] - E["count2"]) * k / 11, A.sfx_tick(900 + 80 * k), 0.45)
sv(E["safe"], "entity.player.levelup", 0, 1.0, 0.7)
sv(E["safe"] + 1.6, "entity.zombie.ambient", 2, 1.1, 0.6)
sf(E["end"], A.sfx_pop(900, 300), 0.7)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "sandbox_dream.mp3"), total + 0.6, start=6)
music *= 0.022 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
mx.masking_report(cues, 0.9)
raw = mx.render(duck=0.55, duck_sfx=0.9)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, audio ok")
