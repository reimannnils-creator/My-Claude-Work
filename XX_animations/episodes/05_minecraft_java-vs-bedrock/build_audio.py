"""Episode 05 (Minecraft stickman): "POV Java players / POV Bedrock players" bridging gag.

Blue stickman (Java): bridges in total panic, 1.3 s per block.
Green stickman (Bedrock): fast-bridges the same gap in 2.4 s while whistling.

Run:  python3 build_audio.py
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

N_BLOCKS = 6
JAVA_STEP = 1.3       # seconds per block, careful
BED_STEP = 0.3        # seconds per block, fast

SEQUENCE = [
    {"id": "open", "pause": 0.4},
    {"id": "p1", "voice": "voice/p1.mp3", "gap": 0.3},
    {"id": "java", "pause": N_BLOCKS * JAVA_STEP},
    {"id": "j1", "voice": "voice/j1.mp3", "over": "java", "offset": 0.45},
    {"id": "j2", "voice": "voice/j2.mp3", "over": "java", "offset": 3.0},
    {"id": "j3", "voice": "voice/j3.mp3", "over": "java", "offset": 5.6},
    {"id": "jend", "pause": 1.9},
    {"id": "j4", "voice": "voice/j4.mp3", "over": "jend", "offset": 0.3},
    {"id": "cut", "pause": 0.4},
    {"id": "p2", "voice": "voice/p2.mp3", "gap": 0.3},
    {"id": "bedrock", "pause": 3.9},
    {"id": "pf", "voice": "voice/pf.mp3", "gap": 1.1},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
st = {k: v["start"] for k, v in cues.items()}
sp = {k: v["speech"][0] for k, v in cues.items() if "speech" in v}

j0, b0 = st["java"], st["bedrock"]
E = dict(
    n_blocks=N_BLOCKS, java_step=JAVA_STEP, bed_step=BED_STEP,
    java_start=j0, java_end=j0 + N_BLOCKS * JAVA_STEP,
    # per block: the moment it is placed (careful: after looking down for a while) / (fast: rhythmic)
    j_place=[j0 + i * JAVA_STEP + 0.55 for i in range(N_BLOCKS)],
    bed_start=b0 + 0.3, b_place=[b0 + 0.3 + i * BED_STEP for i in range(N_BLOCKS)],
    cut=st["cut"], jend=st["jend"], bedrock=b0,
    follow=sp["pf"] - 0.05,
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


# Java: heartbeat under the whole careful crossing, a click per block, tiny footsteps, a gulp or two
t = j0 + 0.12
while t < E["java_end"] + 1.0:
    sfx(A.sfx_thud(0.16, 75, 48), t, 0.2)
    sfx(A.sfx_thud(0.12, 70, 48), t + 0.17, 0.13)
    t += 0.85
for i, tp in enumerate(E["j_place"]):
    sfx(A.sfx_hit(1.15), tp, 0.45)
    sfx(A.sfx_tick(900), tp + 0.45, 0.2)
    sfx(A.sfx_tick(800), tp + 0.62, 0.18)
for k in (2, 5):
    sfx(A.sfx_pop(450, 170), E["j_place"][k] - 0.3, 0.5)           # nervous gulp

# the cut to Bedrock
sfx(A.sfx_pop(1200, 220), E["cut"], 0.6)

# Bedrock: quick rhythmic placing + a calm whistled tune
for tp in E["b_place"]:
    sfx(A.sfx_hit(1.35), tp, 0.45)
melody = [(659.3, 0.22), (783.99, 0.22), (880.0, 0.45), (783.99, 0.22), (659.3, 0.45), (587.33, 0.22), (659.3, 0.22), (783.99, 0.45),
          (880.0, 0.22), (1046.5, 0.45), (880.0, 0.3)]
mx.add_sfx(A.whistle(melody), b0 + 0.1, 0.9)                         # whistling only plays when nobody speaks, so ducking never touches it
sfx(A.sfx_sparkle(1318.5, 4, 0.06), E["b_place"][-1] + 0.5, 0.4)
sfx(A.sfx_pop(), E["follow"], 0.5)

music = A.music_minecraft(total + 0.6, bpm=96, seed=21)
music *= 0.022 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
DUCK_SFX = 0.9
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, DUCK_SFX)
raw = mx.render(duck=0.55, duck_sfx=DUCK_SFX)
A.export_stems(mx, HERE / "work" / "stems")   # voice / sfx / music exactly as mixed

(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
