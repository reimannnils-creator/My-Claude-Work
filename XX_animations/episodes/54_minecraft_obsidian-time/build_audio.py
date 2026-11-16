"""Episode 54 (Minecraft stickman): "How long does it take to mine obsidian?" - timeline + events + sound mix. Java Edition, break time = ceil(1 / (speed / hardness / 30)) ticks with the right tool (hardness 50): diamond (speed 8) 188 ticks = 9.4 s, netherite (speed 9) 167 ticks = 8.35 s, diamond + Efficiency V (speed 8 + 5^2 + 1 = 34) 45 ticks = 2.25 s. Voices: sunny (narrator) + honey (stickman).

Run:  python3 build_audio.py     (or ./make.sh 54_minecraft_obsidian-time from XX_animations/)
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

IDS = "o1,o2,o3,o4,o5,o6".split(",")
SEQUENCE = [{"id": "open", "pause": 0.4}]
SEQUENCE += [{"id": i, "voice": f"voice/{i}.mp3", "gap": 0.4} for i in IDS[:-1]]
SEQUENCE += [{"id": IDS[-1], "voice": f"voice/{IDS[-1]}.mp3", "gap": 1.2}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

assert [len(cues[c]["pauses"]) for c in ("o2", "o3", "o4", "o6")] == [1, 1, 1, 1], "pause layout changed"
import math as _m
TICKS = [_m.ceil(1 / (s / 50 / 30)) for s in (8, 9, 8 + 5 ** 2 + 1)]
assert TICKS == [188, 167, 45], TICKS
SECS = [t / 20 for t in TICKS]                                        # 9.4, 8.35, 2.25
SPEED = 4                                                             # the mining runs are shown 4x sped up
start = [S0("o2") + 0.2, S0("o3") + 0.2, P("o4", 0, 1)]
DUR = [s / SPEED for s in SECS]
hits = [[st + 0.25 + k * 0.35 for k in range(int((d - 0.3) / 0.35) + 1)] for st, d in zip(start, DUR)]
E = dict(
    title=S0("o1"), start=start, dur=DUR, secs=SECS, hits=hits,
    ench=S0("o4") + 0.7,                                              # "Diamond with Efficiency five:"
    portal=S0("o5") - 0.1, follow=P("o6", 0, 1),                      # "Time for a Nether portal!"  "Efficiency five is worth it. | Follow for more!"
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)

SFX_LEVEL = 0.5


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_pop(), E["title"] + 0.5, 0.2)
for hs in hits:
    for h in hs:
        sfx(A.sfx_tick(420), h + 0.12, 0.2)
for i in range(3):
    sfx(A.sfx_pop(220, 90), start[i] + DUR[i], 0.25)
sfx(A.sfx_sparkle(1318.5, 6, 0.06), E["ench"], 0.2)
sfx(A.sfx_ding(784, 1.0), E["portal"] + 0.2, 0.25)
sfx(A.sfx_pop(), E["follow"], 0.3)
music = A.music_minecraft(total + 0.6, bpm=100, seed=54)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
DUCK_SFX = 0.8
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, DUCK_SFX)
raw = mx.render(duck=0.55, duck_sfx=DUCK_SFX)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
