"""Episode 09 (Math Bites #7): "42 folds" - timeline + events + sound mix.

Run:  python3 build_audio.py        (or ./make.sh 09_math_paper-42-folds from XX_animations/)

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
    {"id": "open", "pause": 0.9},
    {"id": "p1", "voice": "voice/p1.mp3", "gap": GAP},
    {"id": "p2", "voice": "voice/p2.mp3", "gap": GAP},
    {"id": "p3", "voice": "voice/p3.mp3", "gap": GAP},
    {"id": "p4", "voice": "voice/p4.mp3", "gap": GAP},
    {"id": "p5", "voice": "voice/p5.mp3", "gap": 1.3},
]
cues, total, clips = A.build_timeline(HERE, SEQUENCE)

# ------------------------------------------------------------------ word-time estimate
# The voice clips contain real pauses (commas / full stops). Between two pauses the words are
# spread by syllable count. That is accurate to roughly +-0.1 s, enough to hang visuals on words.
OVR = {"hundred": 2, "degrees": 2, "thirty": 2, "twenty": 2, "sixty": 2, "ninety": 2, "eighty": 2, "seven": 2,
       "universe": 3, "everything": 3, "millimeter": 4, "notebook": 2, "building": 2, "tallest": 2, "taller": 2, "farther": 2,
       "follow": 2, "nobody": 3, "paper": 2, "again": 2, "about": 2, "twelve": 1, "thickness": 2, "doubles": 2, "every": 2,
       "answer": 2, "tenth": 1, "space": 1, "fold": 1, "folds": 1}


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



def _find(cid, word, nth=0):
    hits = [x for x in W[cid] if re.sub(r"[^a-z-]", "", x[0].lower()) == word]
    return hits[nth]


w_at = lambda cid, word, nth=0: _find(cid, word, nth)[1]   # noqa: E731  start of a word (nth occurrence)
w_end = lambda cid, word, nth=0: _find(cid, word, nth)[2]  # noqa: E731

W = {
    "p1": words("p1", ["Take a sheet of paper,", "one tenth of a millimeter thick.", "Fold it in half.", "Again.", "And again."]),
    "p2": words("p2", ["Every fold doubles the thickness.", "Seven folds: a thick notebook.", "Ten:", "as wide as your hand.",
                       "Twenty-three:", "taller than the tallest building in the world."], skip=(1,)),   # pause 1 is inside "note|book"
    "p3": words("p3", ["Thirty folds:", "you are in space.", "And forty-two folds?", "Farther than the Moon."]),
    "p4": words("p4", ["Forty-two.", "The answer to life,", "the universe, and everything."]),
    "p5": words("p5", ["In real life, nobody can fold paper more than about twelve times.", "Follow for more."]),
}
at = lambda cid, off: cues[cid]["start"] + off   # noqa: E731
print("estimated word times (s):")
for cid, ws in W.items():
    print(" ", cid, " ".join(f"{i}:{w}@{t0:.2f}" for i, (w, t0, t1) in enumerate(ws)))
P = lambda cid, i: cues[cid]["pauses"][i]   # noqa: E731  [start, end] of the i-th detected pause

E = dict(
    # p1 "Take a sheet of paper, | one tenth of a millimeter thick. | Fold it in half. | Again. | And again."   (hook: title + sheet at t=0)
    tenth=w_at("p1", "tenth"), fold1=w_at("p1", "fold"), fold2=w_at("p1", "again"), fold3=w_at("p1", "and"), fold_dur=0.62,
    # p2 "Every fold doubles the thickness. | Seven folds: a thick notebook. | Ten: | as wide as your hand. | Twenty-three: | taller than the tallest building in the world."
    ax_in=cues["p2"]["start"], dbl=w_at("p2", "doubles"), dbl_end=P("p2", 0)[0],
    n7=w_at("p2", "seven"), n7_end=w_end("p2", "folds"), notebook=w_at("p2", "notebook"),
    n10=w_at("p2", "ten"), n10_end=w_end("p2", "ten"), hand=w_at("p2", "hand"),
    n23=w_at("p2", "twenty-three"), n23_end=w_end("p2", "twenty-three"), burj=w_at("p2", "building"),
    # p3 "Thirty folds: | you are in space. | And forty-two folds? | Farther than the Moon."
    p3_start=cues["p3"]["start"], n30_end=w_end("p3", "folds"), space=w_at("p3", "space"),
    moon_show=P("p3", 1)[1], n42_start=w_at("p3", "forty-two"), n42_end=w_end("p3", "folds", 1), moon=w_at("p3", "moon"),
    # p4 "Forty-two. | The answer to life, | the universe, and everything."
    p4_start=cues["p4"]["start"], forty2=w_at("p4", "forty-two"), answer=w_at("p4", "answer"), universe=w_at("p4", "universe"),
    source=cues["p4"]["speech"][1] + 0.1,
    # p5 "In real life, nobody can fold paper more than about twelve times. | Follow for more."
    p5_start=cues["p5"]["start"], drop=w_at("p5", "nobody"), twelve=w_at("p5", "twelve"), follow=P("p5", 0)[1] - 0.05,
)
E = {k: (v if isinstance(v, int) else round(float(v), 3)) for k, v in E.items()}
A.write_timeline(HERE, cues, total, E)

mx = A.Mixer(total)
mx.add_voice(clips)
SFX_LEVEL = 0.3


def sfx(x, t, g=1.0):
    mx.add_sfx(x, t, g * SFX_LEVEL)


# --- p1: the sheet and three folds (rising pitch)
sfx(A.sfx_ding(784, 1.3), 0.15, 0.6)
for i, k in enumerate(["fold1", "fold2", "fold3"]):
    sfx(A.sfx_pop(520 + 110 * i, 220), E[k] + E["fold_dur"] - 0.1, 0.5)
# --- p2: doubling, then the three reference points; chimes AFTER the words
for i in range(3):
    sfx(A.sfx_tick(1500 + 160 * i), E["ax_in"] + 0.5 + 0.5 * i, 0.4)
sfx(A.sfx_ding(1046.5, 1.0), E["n7_end"] + 0.15, 0.45)
sfx(A.sfx_pop(), E["notebook"] + 0.55, 0.4)
sfx(A.sfx_ding(1175, 1.0), E["n10_end"] + 0.15, 0.5)
sfx(A.sfx_pop(), E["hand"] + 0.5, 0.4)
for i in range(6):                                                    # the counter races 10 -> 23
    sfx(A.sfx_tick(1400 + 120 * i), E["n23"] - 0.5 + 0.17 * i, 0.3)
sfx(A.sfx_ding(1318.5, 1.1), E["n23_end"] + 0.15, 0.5)
sfx(A.sfx_pop(), E["burj"] + 0.6, 0.4)
# --- p3: space, the Moon
sfx(A.sfx_ding(1568, 1.1), E["p3_start"] + 0.95, 0.5)
sfx(A.sfx_pop(560, 220), E["space"] + 0.45, 0.45)
sfx(A.sfx_pop(500, 200), E["moon_show"] + 0.05, 0.4)
for i in range(6):
    sfx(A.sfx_tick(1500 + 140 * i), E["n42_start"] + 0.12 + 0.17 * i, 0.3)
sfx(A.sfx_sparkle(1318.5, 5, 0.07), E["n42_end"] + 0.35, 0.5)
# --- p4: the joke
sfx(A.sfx_ding(1046.5, 1.5), E["p4_start"] + 0.9, 0.5)
sfx(A.sfx_pop(), E["answer"] - 0.05, 0.35)
sfx(A.sfx_ding(1568, 1.2), cues["p4"]["speech"][1] + 0.12, 0.5)
# --- p5: reality check
sfx(A.sfx_pop(500, 180), E["drop"] + 0.05, 0.4)
sfx(A.sfx_ding(784, 1.0), E["twelve"] + 0.7, 0.5)
sfx(A.sfx_pop(), E["follow"], 0.5)

music = A.music_math(total + 0.6, bpm=58, seed=23)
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
