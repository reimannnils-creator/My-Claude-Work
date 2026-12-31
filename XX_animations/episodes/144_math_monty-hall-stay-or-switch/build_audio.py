"""Episode 144 (clean look, series YOU DECIDE): Monty Hall part 1 - three doors, you pick door 1, the host (who knows where the car is) opens door 3 (goat). Stay or switch? Comment your pick.
The answer (switch wins 2/3) is episode 150, which opens with a 'YESTERDAY' banner. Voice storm.
Run:  ./make.sh 144_math_monty-hall-stay-or-switch   (from XX_animations/)
"""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "m1": "Three doors. Behind one is a car. Behind the others, goats.",
    "m2": "You pick door one. The host knows where the car is, and opens door three. A goat!",
    "m3": "Now he asks: stay with door one, or switch to door two?",
    "m4": "Comment your pick. The answer comes in the next video!",
}
SEQ = [{"id": "open", "pause": 0.3}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.0, 0.3, 0.3, 0.25])] + [{"id": "end", "pause": 1.8}]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


E = dict(legCar=wp("m1", "car"), legGoat=wp("m1", "goats"), pick=wp("m2", "You pick"), host=wp("m2", "The host"), open=wp("m2", "opens door three"),
         stay=wp("m3", "stay with"), sw=wp("m3", "switch to"), ask=cues["m4"]["start"] - 0.05, hA=cues["m4"]["start"] + 0.6, hB=cues["m4"]["start"] + 1.1, foot=wp("m4", "The answer") - 0.1)
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


for i in range(3):
    sfx(A.sfx_pop(500 + 120 * i, 900 + 120 * i), 0.35 + i * 0.14, 0.3)
sfx(A.sfx_ding(1318.5, 0.8), E["legCar"], 0.3); sfx(A.sfx_pop(400, 300), E["legGoat"], 0.25); sfx(A.sfx_pop(380, 280), E["legGoat"] + 0.15, 0.25)
sfx(A.sfx_pop(), E["pick"], 0.35); sfx(A.sfx_ding(1046.5, 0.8), E["pick"] + 0.03, 0.25)
sfx(A.sfx_tick(900), E["host"], 0.2)
sfx(A.sfx_whoosh(0.5, 300, 1500, rising=True), E["open"] - 0.05, 0.2); sfx(A.sfx_thud(0.4, 120, 60), E["open"] + 0.5, 0.35); sfx(A.sfx_pop(500, 150), E["open"] + 0.35, 0.3)
sfx(A.sfx_pop(), E["stay"], 0.3); sfx(A.sfx_pop(900, 1300), E["sw"], 0.3); sfx(A.sfx_whoosh(0.4, 600, 2400, rising=True), E["sw"], 0.15)
sfx(A.sfx_ding(784, 1.0), E["ask"], 0.3); sfx(A.sfx_pop(900, 300), E["hA"], 0.3); sfx(A.sfx_pop(900, 300), E["hB"], 0.3); sfx(A.sfx_sparkle(), E["foot"], 0.3)
music = A.music_math(total + 0.6, bpm=72, seed=144)
music *= 0.022 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, 0.9)
raw = mx.render(duck=0.5, duck_sfx=0.9)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
