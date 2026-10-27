"""Episode 13 (Minecraft stickman): "Pickaxe tiers, ranked" - timeline + events + sound mix.

Each tier: name is spoken, then he mines the matching block with the matching pickaxe (3 hits, break, drop).
Gold: the golden pickaxe is wood tier -> the gold ore drops nothing. "Why? I mean... what is this?!"

Run:  python3 build_audio.py     (or ./make.sh 13_minecraft_pickaxe-tiers from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TIERS = ["tw", "ts", "tc", "ti", "td", "tn"]           # wooden stone copper iron diamond netherite
SEQUENCE = [{"id": "open", "pause": 0.3}, {"id": "t0", "voice": "voice/t0.mp3", "gap": 0.2}]
for v in TIERS:
    SEQUENCE += [{"id": v, "voice": f"voice/{v}.mp3"}, {"id": "a_" + v, "pause": 1.25}]
SEQUENCE += [
    {"id": "tg", "voice": "voice/tg.mp3"},
    {"id": "a_tg", "pause": 1.75},                      # three hits, break, nothing drops, he stares
    {"id": "tq", "voice": "voice/tq.mp3", "gap": 0.15},
    {"id": "te", "voice": "voice/te.mp3", "gap": 0.0},
    {"id": "end", "pause": 0.7},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}

ids = TIERS + ["tg"]
hits, brk, collect, slot = [], [], [], []
for v in ids:
    a0 = st["a_" + v]
    h = [a0 + 0.12, a0 + 0.40, a0 + 0.68]
    hits.append(h); brk.append(h[2]); collect.append(h[2] + 0.5)
    slot.append(cues[v]["speech"][1] + 0.02)           # slot reveals right after the name is spoken

E = dict(
    tier_start=[st[v] for v in ids], hits=hits, brk=brk, collect=collect[:-1], slot=slot,
    slide0=st["te"] + 0.45, slide1=st["te"] + 1.25,
    follow=cues["te"]["pauses"][0][1],
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6
PITCH = [0.75, 0.95, 1.05, 1.15, 1.3, 1.45, 1.2]


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


for i, v in enumerate(ids):
    sfx(A.sfx_pop(500, 900), slot[i], 0.35)             # slot fills
    for j, t in enumerate(hits[i]):
        sfx(A.sfx_hit(PITCH[i] * (1 + 0.04 * j)), t, 0.5)
    if v == "tg":
        sfx(A.sfx_pop(260, 90), brk[i] + 0.02, 0.5)     # dull "womp": nothing drops
    else:
        sfx(A.sfx_pop(900, 380), brk[i] + 0.02, 0.45)   # block breaks
        sfx(A.sfx_ding(1568, 0.35), brk[i] + 0.12, 0.2)  # item pops out
        sfx(A.sfx_pop(600, 1000), collect[i] + 0.3, 0.4)  # picked up
sfx(A.sfx_ding(1047, 0.6), E["slide1"] + 0.05, 0.35)    # gold icon has arrived at the wooden slot (inside the pause)
sfx(A.sfx_pop(), E["follow"], 0.35)

music = A.music_minecraft(total + 0.6, bpm=100, seed=13)
music *= 0.022 / (np.sqrt((music ** 2).mean()) + 1e-9)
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
