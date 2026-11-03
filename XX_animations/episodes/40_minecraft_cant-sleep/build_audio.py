"""Episode 40 (Minecraft stickman): "Why can't I sleep?!" - "You may not rest now, there are monsters nearby" - timeline + events + sound mix.
Voice: cedar (gpt_4o_mini_tts).

Run:  python3 build_audio.py     (or ./make.sh 40_minecraft_cant-sleep from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

SEQUENCE = [{"id": "open", "pause": 0.5}]
for i in range(1, 5):
    SEQUENCE.append({"id": f"z{i}", "voice": f"voice/z{i}.mp3", "gap": 0.4})
SEQUENCE += [{"id": "z5", "voice": "voice/z5.mp3"}, {"id": "end", "pause": 1.0}]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)
P = lambda cid, i, side: cues[cid]["pauses"][i][side]   # noqa: E731
S0 = lambda cid: cues[cid]["speech"][0]   # noqa: E731
S1 = lambda cid: cues[cid]["speech"][1]   # noqa: E731

E = dict(
    # z1 "It's night. | Time to sleep."   (he lies down on the bed; the game refuses: the zombie outside is "nearby")
    lie0=S1("z1") - 0.7, rise0=S1("z1") + 0.05, msg1=S1("z1") + 0.05,
    # z2 "Monsters nearby? | It's just one zombie."   (he walks to the zombie)
    walk0=P("z2", 0, 1) - 0.1, hit=S0("z3") + 0.25,
    # z3 "One punch. | Okay. | Now I can finally sleep."   (zombie flies off; he walks back and lies down; a second zombie arrives)
    back0=P("z3", 0, 1), lie1=S1("z3") - 0.8, z2in=S1("z3") - 0.95, rise1=S1("z3") + 0.35, msg2=S1("z3") + 0.35,
    # z4 "Seriously? | Another one?"   z5 "Minecraft. | Follow for more."
    follow=P("z5", 0, 1) - 0.1,
)
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.6


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


for k in ("lie0", "lie1"):
    sfx(A.sfx_pop(500, 300), E[k], 0.2)
for k in ("msg1", "msg2"):
    sfx(A.sfx_pop(700, 280), E[k], 0.25); sfx(A.sfx_thud(0.15, 200, 90), E[k], 0.15)
sfx(A.sfx_pop(180, 90), 1.0, 0.18); sfx(A.sfx_pop(170, 80), E["walk0"] + 0.8, 0.18)    # zombie groans
sfx(A.sfx_hit(0.8), E["hit"], 0.5); sfx(A.sfx_whoosh(0.7, 300, 1800, True), E["hit"] + 0.05, 0.25); sfx(A.sfx_thud(0.3, 140, 60), E["hit"] + 0.9, 0.3)
sfx(A.sfx_pop(170, 80), E["z2in"], 0.2)
sfx(A.sfx_pop(), E["follow"], 0.3)

music = A.music_minecraft(total + 0.6, bpm=84, seed=40)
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
