"""Episode 07 (Math Bites #5): "The golden angle" - timeline + events + sound mix.

Run:  python3 build_audio.py        (or ./make.sh 07_math_golden-angle from XX_animations/)

Events are computed from timeline.json cues: the start of each voice line, the detected
pauses inside it, and a word-time estimate (syllable-proportional between the pauses).
"""
import pathlib
import re
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "pipeline"))
import audio_lib as A  # noqa: E402

GAP = 0.6
SEQUENCE = [
    {"id": "open", "pause": 1.0},
    {"id": "g1", "voice": "voice/g1.mp3", "gap": GAP},
    {"id": "g2", "voice": "voice/g2.mp3", "gap": GAP},
    {"id": "g3", "voice": "voice/g3.mp3", "gap": GAP},
    {"id": "g4", "voice": "voice/g4.mp3", "gap": GAP},
    {"id": "g5", "voice": "voice/g5.mp3", "gap": GAP},
    {"id": "g6", "voice": "voice/g6.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)

# ------------------------------------------------------------------ word-time estimate
# The voice clips contain real pauses (commas / full stops). Between two pauses the words are
# spread by syllable count. That is accurate to roughly +-0.1 s, enough to hang visuals on words.
OVR = {"hundred": 2, "degrees": 2, "thirty": 2, "twenty": 2, "sixty": 2, "ninety": 2, "eighty": 2, "seven": 2,
       "fibonacci": 4, "universe": 3, "everything": 3, "sunflower": 3, "exactly": 3, "divided": 3, "simple": 2,
       "fractions": 2, "always": 2, "golden": 2, "angle": 2, "nature": 2, "follow": 2, "ugly": 2, "little": 2,
       "further": 2, "other": 2, "perfectly": 3, "irrational": 4, "spirals": 2, "numbers": 2, "phi": 1}


def syl(w):
    w = re.sub(r"[^a-z]", "", w.lower())
    if w in OVR:
        return OVR[w]
    n = len(re.findall(r"[aeiouy]+", w))
    return max(1, n - 1 if w.endswith("e") and not w.endswith("le") and n > 1 else n)


def words(cid, chunks, skip=()):
    """chunks = the line split at the detected pauses (one string per phrase). -> [(word, t0, t1)]"""
    c = cues[cid]
    P = [p for i, p in enumerate(c["pauses"]) if i not in skip]
    assert len(P) == len(chunks) - 1, (cid, len(P), len(chunks))
    s0, s1 = c["speech"]
    spans = [(s0, P[0][0] if P else s1)] + [(P[i][1], P[i + 1][0] if i + 1 < len(P) else s1) for i in range(len(P))]
    out = []
    for (a, b), ch in zip(spans, chunks):
        ws = ch.split()
        sy = [sum(syl(p) for p in w.split("-")) for w in ws]
        tot, acc = sum(sy), 0
        for w, s in zip(ws, sy):
            out.append((w, a + (b - a) * acc / tot, a + (b - a) * (acc + s) / tot))
            acc += s
    return out


W = {
    "g1": words("g1", ["Why do sunflower seeds turn by exactly one hundred thirty seven point five degrees?"]),
    "g2": words("g2", ["Each new seed grows a little further out,", "and turns a little.",
                       "Turn by one hundred twenty degrees,", "and you get three ugly spokes."]),
    "g3": words("g3", ["One hundred eighty degrees:", "two spokes.", "Ninety degrees:", "four.",
                       "Simple fractions", "always leave gaps."]),
    "g4": words("g4", ["But the golden angle,", "three hundred sixty degrees divided by phi squared,",
                       "is as far from any simple fraction as an angle can be.", "So the seeds pack perfectly."]),
    "g5": words("g5", ["Count the spirals,", "and you always find Fibonacci numbers.",
                       "Twenty-one one way,", "thirty-four the other."]),
    "g6": words("g6", ["Nature found the most irrational angle there is.", "Follow for more."]),
}


def _find(cid, word, nth=0):
    hits = [x for x in W[cid] if re.sub(r"[^a-z-]", "", x[0].lower()) == word]
    return hits[nth]


w_at = lambda cid, word, nth=0: _find(cid, word, nth)[1]   # noqa: E731  start of a word (nth occurrence)
w_end = lambda cid, word, nth=0: _find(cid, word, nth)[2]  # noqa: E731
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
print("estimated word times (s):")
for cid, ws in W.items():
    print(" ", cid, " ".join(f"{i}:{w}@{t0:.2f}" for i, (w, t0, t1) in enumerate(ws)))

E = dict(
    # g1 "Why do sunflower seeds turn by exactly | 137.5 degrees?"  (hook: title + growing sunflower from t=0)
    sweep0=0.0, sweep1=3.5, golden_label=w_at("g1", "one"), g1_end=w_end("g1", "degrees"),
    # g2 "Each new seed grows a little further out, | and turns a little. | Turn by 120 degrees, | and you get three ugly spokes."
    c_start=at("g2", 0.0), c_step0=at("g2", 0.25), c_dt=0.27, c_nsteps=9,
    s120_sweep=cues["g2"]["pauses"][1][1], a120_label=w_at("g2", "turn"), spokes3=w_at("g2", "three"),
    # g3 "180 degrees: | two spokes. | Ninety degrees: | four. | Simple fractions | always leave gaps."
    a180=cues["g3"]["start"], a180_sweep=cues["g3"]["start"], spokes2=cues["g3"]["pauses"][0][1],
    a90=cues["g3"]["pauses"][1][1], a90_sweep=cues["g3"]["pauses"][1][1], spokes4=cues["g3"]["pauses"][2][1],
    fractions=cues["g3"]["pauses"][3][1], gaps=w_at("g3", "gaps"),
    # g4 "But the golden angle, | 360 / phi^2, | is as far from any simple fraction as an angle can be. | So the seeds pack perfectly."
    g4_title=at("g4", 0.0), phi_def=at("g4", 0.35), f_div=cues["g4"]["pauses"][0][1], f_phi2=w_at("g4", "phi"),
    f_result=cues["g4"]["pauses"][1][0] + 0.1, cmp_in=cues["g4"]["pauses"][1][1], cmp_bad=w_at("g4", "simple"), perfect=cues["g4"]["pauses"][2][1],
    # g5 "Count the spirals, | and you always find Fibonacci numbers. | Twenty-one one way, | thirty-four the other."
    s5_start=at("g5", 0.0), fib_strip=cues["g5"]["pauses"][0][1], m21=cues["g5"]["pauses"][1][1], m34=cues["g5"]["pauses"][2][1],
    # g6 "Nature found the most irrational angle there is. | Follow for more."
    g6_start=at("g6", 0.0), irr=w_at("g6", "irrational"), follow=cues["g6"]["pauses"][0][1] - 0.1,
)
E = {k: (v if isinstance(v, int) else round(float(v), 3)) for k, v in E.items()}
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


# --- g1: a soft rising run while the sunflower sweeps, chime after the number
for i in range(6):
    sfx(A.sfx_pop(520 + 60 * i, 200), 0.25 + i * 0.5, 0.35)
sfx(A.sfx_ding(784, 1.4), E["g1_end"] + 0.15, 0.7)                      # after "degrees", not on it
# --- g2: seeds of the construction, then the 120 degree stage
for i in range(E["c_nsteps"]):
    sfx(A.sfx_tick(1500 + 90 * i), E["c_step0"] + i * E["c_dt"], 0.5)
sfx(A.sfx_pop(500, 200), E["s120_sweep"], 0.5)
sfx(A.sfx_thud(0.35, 110, 55), cues["g2"]["speech"][1] + 0.1, 0.5)      # low tonal thud right AFTER "ugly spokes"
# --- g3
sfx(A.sfx_pop(600, 220), E["a180_sweep"] + 0.05, 0.45)
sfx(A.sfx_tick(2000), E["spokes2"] + 0.2, 0.6)
sfx(A.sfx_pop(680, 240), E["a90_sweep"], 0.45)
sfx(A.sfx_tick(2200), E["spokes4"] + 0.2, 0.6)
sfx(A.sfx_pop(520, 200), E["fractions"] + 0.05, 0.5)
# --- g4: formulas appear after the words
sfx(A.sfx_ding(1046.5, 1.0), E["phi_def"] + 1.0, 0.45)
sfx(A.sfx_tick(2000), E["f_div"] + 0.2, 0.6)
sfx(A.sfx_ding(1318.5, 1.2), E["f_result"] + 0.5, 0.6)
sfx(A.sfx_pop(), E["cmp_in"] + 0.05, 0.5)
sfx(A.sfx_sparkle(1568, 5, 0.06), E["perfect"] + 1.2, 0.5)
# --- g5: Fibonacci strip, the two colourings
sfx(A.sfx_pop(600, 220), E["s5_start"] + 0.05, 0.45)
sfx(A.sfx_tick(2100), E["fib_strip"] + 0.15, 0.5)
sfx(A.sfx_ding(1046.5, 1.0), E["m21"] + 0.15, 0.6)
sfx(A.sfx_ding(1318.5, 1.2), E["m34"] + 0.15, 0.6)
# --- g6
sfx(A.sfx_ding(784, 1.2), E["g6_start"] + 0.1, 0.5)
sfx(A.sfx_pop(), E["follow"], 0.5)

music = A.music_math(total + 0.6, bpm=58, seed=17)
music *= 0.02 / (np.sqrt((music ** 2).mean()) + 1e-9)
mx.set_music(music, 1.0)
DUCK_SFX = 0.9
print("masking check (loudest effect vs voice inside each spoken line, after ducking):")
mx.masking_report(cues, DUCK_SFX)
raw = mx.render(duck=0.5, duck_sfx=DUCK_SFX)
A.export_stems(mx, HERE / "work" / "stems")

(HERE / "audio").mkdir(exist_ok=True)
A.write_wav(HERE / "audio" / "mix_raw.wav", raw)
A.master(HERE / "audio" / "mix_raw.wav", HERE / "audio" / "mix.wav")
(HERE / "audio" / "mix_raw.wav").unlink()
print(f"total {total:.2f}s, events {len(E)}, audio ok")
