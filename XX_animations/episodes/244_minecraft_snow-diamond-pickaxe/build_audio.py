"""Episode 244: POV - you mine snow with a diamond pickaxe (Christmas, 3D). Voice honey (Claude Hub)."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "s0": "Snow! Time for a snowball fight!",
    "s1": "He digs, and digs, and digs.",
    "s2": "Where are my snowballs?!",
    "s3": "Snow needs a shovel. Even a diamond pickaxe drops nothing.",
    "s4": "Hit like, and he gets a shovel.",
    "s5": "Ow! Thank you!",
    "s6": "What should he mine next? Comment below!",
}
SEQ = [{"id": "open", "pause": 0.35}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.45, 1.5, 0.5, 0.45, 0.5, 3.3, 1.9])]
cues, total, clips = A.build_timeline(HERE, SEQ)
S = {k: cues[k]["speech"] for k in TXT}
dig2 = cues["s5"]["end"] + 0.5
E = dict(dig=S["s1"][0] - 0.3, brk=S["s2"][0] - 0.35, panel=S["s3"][0] - 0.1, like=S["s4"][1] - 0.15, bonk=S["s5"][0] - 0.12,
         dig2=dig2, brk2=dig2 + 0.95, throw=dig2 + 1.8, splat=dig2 + 2.2, q=S["s6"][0] - 0.1)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sv(t, ev, idx=0, pitch=1.0, gain=1.0):
    mx.add_sfx(A.vanilla(ev, idx, pitch, 1.0, 3.0), t, gain * 0.9)


def sf(t, x, gain=1.0):
    mx.add_sfx(x, t, gain * 0.5)


for i, dt in enumerate((0.1, 0.33, 0.56, 0.8)):
    sv(dt, "block.snow.step", i, 1.0, 0.55)
t, i = E["dig"] + 0.26, 0
while t < E["brk"] - 0.05:
    sv(t, "block.snow.hit", i, 1.0, 0.9); t += 0.42; i += 1
sv(E["brk"], "block.snow.break", 0, 1.0, 1.0)
sv(E["panel"], "block.note_block.bell", 0, 1.0, 0.5)
sv(E["like"], "ui.button.click", 0, 1.0, 0.9)
sv(E["like"] + 0.1, "entity.experience_orb.pickup", 0, 1.2, 0.7)
sf(E["bonk"] - 0.4, A.sfx_fall(0.4), 0.45)
sv(E["bonk"], "block.anvil.land", 0, 1.6, 0.45)
sv(E["bonk"] + 0.05, "entity.player.hurt", 0, 1.0, 0.8)
for i, d in enumerate((0.15, 0.45, 0.75)):
    sv(E["dig2"] + d, "block.snow.hit", i, 1.1, 0.9)
sv(E["brk2"], "block.snow.break", 1, 1.0, 1.0)
for i in range(4):
    sv(E["brk2"] + 0.35 + i * 0.12, "entity.item.pickup", i, 1.0 + i * 0.08, 0.8)
sf(E["throw"], A.sfx_whoosh(0.4, 400, 2200, rising=True), 0.7)
sv(E["splat"], "block.snow.break", 2, 0.8, 1.0)
sv(E["splat"] + 0.06, "block.snow.place", 0, 0.7, 1.0)
sf(E["q"], A.sfx_pop(900, 300), 0.6)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "christmas_bells.mp3"), total + 0.6, start=0)
music *= 0.026 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
mx.masking_report(cues, 0.9)
raw = mx.render(duck=0.55, duck_sfx=0.9)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, audio ok")
