"""Episode 257 (clean look): 9 presents, 9! = 362,880 orders; 12! = 479,001,600. Voice storm (atempo 1.15)."""
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

TXT = {
    "m0": "Nine presents under the tree. In how many different orders can you open them?",
    "m1": "Nine choices first, times eight, times seven, all the way down: three hundred sixty-two thousand orders!",
    "m2": "One new order every night would take almost a thousand years!",
    "m3": "With just twelve presents, it's four hundred seventy-nine million. How many presents did you get?",
}
SEQ = [{"id": "open", "pause": 0.2}] + [{"id": k, "voice": f"voice/{k}.mp3", "gap": g} for k, g in zip(TXT, [0.35, 0.5, 0.6, 1.8])]
cues, total, clips = A.build_timeline(HERE, SEQ)


def wp(cid, sub, end=False):
    s0, s1 = cues[cid]["speech"]
    i = TXT[cid].index(sub) + (len(sub) if end else 0)
    return s0 + (s1 - s0) * i / len(TXT[cid])


S = {k: cues[k]["speech"] for k in TXT}
E = dict(shuf=wp("m0", "In how many"), s2=S["m1"][0] - 0.15, s2b=wp("m1", "three hundred"), s3=S["m2"][0] - 0.2, s3end=S["m2"][1],
         s4=S["m3"][0] - 0.2, big=wp("m3", "four hundred", True), cta=wp("m3", "How many"))
A.write_timeline(HERE, cues, total, E)
mx = A.Mixer(total)
mx.add_voice(clips)


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * 0.3)


sfx(A.sfx_ding(784, 1.0), 0.05, 0.4)
n = 0
while E["shuf"] + 0.55 * n < E["s2"] - 0.3:
    sfx(A.sfx_tick(1400 + 90 * (n % 4)), E["shuf"] + 0.55 * n, 0.3); n += 1
d = (E["s2b"] - E["s2"]) / 9
for i in range(9):
    sfx(A.sfx_pop(460 + 45 * i, 200), E["s2"] + 0.1 + i * d, 0.22)
sfx(A.sfx_ding(1047, 1.0), E["s2"] + 0.1 + 8 * d, 0.4)
for i in range(16):
    sfx(A.sfx_tick(900 + 60 * i), E["s3"] + 0.3 + (E["s3end"] - E["s3"] - 0.5) * (i / 16) ** 0.6, 0.22)
sfx(A.sfx_ding(880, 1.0), E["s3end"] - 0.2, 0.4)
sfx(A.sfx_whoosh(0.5, 500, 1800, rising=True), E["s4"] + 0.2, 0.16); sfx(A.sfx_ding(1175, 1.2), E["big"], 0.45); sfx(A.sfx_pop(900, 300), E["cta"], 0.4)
music = A.music_file(str(HERE.parent.parent / "assets" / "music" / "christmas_bells.mp3"), total + 0.6, start=30)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
mx.masking_report(cues, 0.9)
raw = mx.render(duck=0.55, duck_sfx=0.9)
A.export_stems(mx, HERE / "work" / "stems")
(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
