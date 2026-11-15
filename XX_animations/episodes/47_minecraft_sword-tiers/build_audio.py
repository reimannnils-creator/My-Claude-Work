"""Episode 47 (Minecraft stickman): "Sword tiers: hits to kill a zombie" - timeline + events + sound mix.
Java Edition, fully charged hits, no crits: a zombie has 20 HP and 2 points of natural armor, so a hit of d damage deals
d * (1 - max(0.4, 2 - d/2) / 25). Wood/gold 4 -> 3.936 (6 hits, five leave 0.32 HP), stone 5 -> 4.92 (5), iron 6 -> 5.904 (4),
diamond 7 -> 6.888 (3), netherite 8 -> 7.872 (3). Voices: sunny (narrator) + honey (stickman).

Run:  python3 build_audio.py     (or ./make.sh 47_minecraft_sword-tiers from XX_animations/)
"""
import math
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

DMG = [4, 4, 5, 6, 7, 8]                                   # wood, gold, stone, iron, diamond, netherite
HITS = [math.ceil(20 / (d * (1 - max(0.4, 2 - d / 2) / 25)) - 1e-9) for d in DMG]
assert HITS == [6, 6, 5, 4, 3, 3], HITS

SEQUENCE = [{"id": "open", "pause": 0.4}]
for i in range(1, 7):
    SEQUENCE.append({"id": f"s{i}", "voice": f"voice/s{i}.mp3", "gap": 0.4})
SEQUENCE += [{"id": "s7", "voice": "voice/s7.mp3"}, {"id": "end", "pause": 0.9}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

# board: when each sword's row appears (name) and when its number is said
s4mid = (P("s4", 0, 1) + S1("s4")) / 2
row = [S0("s3"), S0("s4"), P("s4", 0, 1), s4mid, S0("s5"), P("s5", 1, 1)]
num = [P("s3", 0, 1), P("s4", 0, 0) - 0.55, P("s4", 0, 1) + 0.4, s4mid + 0.35, P("s5", 0, 1), P("s5", 2, 1)]
# fights: wood is slow (five quick hits, a pause on 0.3 HP while he says "not five", then the sixth); the rest at a fixed tempo
TEMPO, SPAWN = 0.2, 0.35
fight, hits = [S0("s3") + 0.15], [[S0("s3") + 0.5 + k * 0.22 for k in range(5)] + [P("s3", 1, 1) + 0.35]]
end = hits[0][-1]
for i in range(1, 6):
    t0 = max(row[i], end + 0.25)
    fight.append(t0); hits.append([t0 + SPAWN + k * TEMPO for k in range(HITS[i])]); end = hits[i][-1]
E = dict(
    title=S0("s1"), find=S0("s2"), row=row, num=num, fight=fight, hits=hits,
    armor=P("s3", 1, 1) + 0.9,                               # "...because zombies have a little natural armor"
    ask=S0("s6"), yes=S0("s7"), follow=P("s7", 0, 1),
)
assert end < S0("s6"), (end, S0("s6"))
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.5


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


sfx(A.sfx_pop(), E["title"], 0.3)
for i, hs in enumerate(hits):
    sfx(A.sfx_pop(700, 300), fight[i], 0.15)                                      # zombie spawns
    for k, h in enumerate(hs):
        sfx(A.sfx_hit(0.6), h, 0.22)
        if k == len(hs) - 1:
            sfx(A.sfx_pop(220, 90), h + 0.08, 0.25)                               # zombie dies (puff)
for t in num:
    sfx(A.sfx_tick(1300), t, 0.25)
sfx(A.sfx_ding(1046.5, 0.8), E["yes"], 0.3)
sfx(A.sfx_pop(), E["follow"], 0.3)

music = A.music_minecraft(total + 0.6, bpm=104, seed=47)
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
