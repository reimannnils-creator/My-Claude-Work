"""Reference values for web/tests/unit.mjs, computed with the Python implementation.

    python3 web/tests/gen_unit_ref.py          # writes web/tests/unit_ref.json

Unlike golden.json (tools/dump_golden.py) nothing is rounded here, so hash values, filter
coefficients and plans can be compared at full precision.
"""

from __future__ import annotations

import dataclasses
import json
import os
import sys

import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
sys.path.insert(0, ROOT)

from villagertts import VOICES, VillagerTTS, prosody, textproc  # noqa: E402
from villagertts.engine import VillagerTTS as Engine  # noqa: E402
from villagertts.events import VARIANTS, event_units  # noqa: E402
from villagertts.phonology import g2p, syllabify  # noqa: E402
from villagertts.synth import _anti, _dcblock, _highpass2, _lowpass1, _res  # noqa: E402
from villagertts.util import hash01, hash32, hash_pm  # noqa: E402


def unit_dict(u):
    d = dataclasses.asdict(u)
    d["contour"] = [[float(f), float(p)] for f, p in d["contour"]]
    return d


def item_dict(i):
    return {"kind": i.kind, "name": i.name, "value": i.value, "end": i.end,
            "words": [{"text": w.text, "punct": w.punct, "caps": w.caps, "emph": w.emph} for w in i.words]}


def syl_dict(s):
    return dataclasses.asdict(s)


out: dict = {}

# --------------------------------------------------------------------------- hashing
HASH_CASES = [
    [""], ["a"], ["Hallo", 0, "melody"], ["hallo", 7, 3, "syl"], ["ä", "ß", "日本語"], [0], [-1], [2 ** 31],
    [4294967296], ["x", 123456789, "y"], ["\x1f"], ["yes", 1, 0, "dur"], ["Reisender", 0, "gap"],
    ["emoji", "😀"], ["Smaragde", 42, 17, "g"], ["", "", ""], ["ambient", -3, 5, "pitch"],
]
out["hash"] = [{"parts": p, "h32": hash32(*p), "h01": hash01(*p), "pm": hash_pm(*p)} for p in HASH_CASES]

# ----------------------------------------------------------------------------- numbers
NUMS = [0, 1, 2, 7, 11, 12, 13, 16, 17, 19, 20, 21, 30, 31, 70, 99, 100, 101, 110, 111, 121, 199, 200,
        342, 999, 1000, 1001, 1011, 1100, 1999, 2000, 2021, 10000, 12000, 21000, 100000, 100001,
        123456, 999999, 1000000, 1000001, 2000000, 2500000, 12345678, 999999999, 1000000000,
        12345678901, 10 ** 30]
out["numbers"] = [{"n": str(n), "de": textproc.number_to_words(n, True), "en": textproc.number_to_words(n, False)}
                  for n in NUMS]

import sys as _sys, unicodedata as _ud  # noqa: E402,E401
out["digits"] = {"unicode": _ud.unidata_version, "nd": {str(cp): int(chr(cp)) for cp in range(_sys.maxunicode + 1)
                                                         if _ud.category(chr(cp)) == "Nd"}}

# ------------------------------------------------------------------------------- parse
PARSE_CASES = [
    ("Ich habe 21 Smaragde", "de"), ("3,5 und -2", "de"), ("5-6", "de"), ("Hallo.", "de"),
    ("Hallo!", "de"), ("Hallo?", "de"), ("Hallo...", "de"), ("Hallo, du", "de"), ("Hallo", "de"),
    ("Was?!", "de"), ("Nein!!!", "de"), ("Hi [yes] [pause 300ms] [no 2] ok", "en"), ("[ja]", "de"),
    ("[nein]", "de"), ("[aua] [tod] [handel] [hmm]", "de"), ("[pitch +3] a [speed 1.5] b [reset]", "en"),
    ("a [wat] b", "en"), ("Das ist SEHR gut, I am", "de"), ("Sieh https://x.y/z 😀 an", "de"),
    ("mail me at a.b@c.de now", "en"), ("", "de"), ("   \n\t ", "de"), ("A & B 50% 1+1=2", "de"),
    ("A & B 50% 1+1=2", "en"), ("x\ny\n\nz", "en"), ("«Zitat» (Klammer) *stark* _unter_ #tag", "de"),
    ("don't stop l'été", "en"), ("Ünïcödé ÄÖÜ ÄÖÜ", "de"), ("Zahl 1234567.89 und 12.5.2024", "de"),
    ("dash — and – here", "en"), ("[pause 1.5s] [pause 0,5] [pause 20] [pause 5] [pause] [pause abc]", "en"),
    ("[speed 0] [PITCH -3] [Tonhöhe 2] [ton 1,5] [tempo 2] [energy 0.5] [volume 1_0]", "de"),
    ("[yes -1] [yes 1e3] [yes 2.9] [yes 1e30] [no  2 ]", "en"), ("[ yes ] [  pause   250 ms ]", "en"),
    ("Wort1 wort 2 x3 4x -7 a-5 (5) 007", "de"), ("Preis: 3,50 Euro; super!", "de"),
    ("hello... world?! ok.", "en"), ("1000000 und 1234567890123", "de"), ("[normal] Ende", "de"),
    ("end,… then;: x", "en"), ("tab\tseparated\r\nlines", "en"), ("日本語のテキスト Привет", "de"),
    ("abc55 -5 a-5 x-5y 5-6 --5 _5 ä5 5ä 1.2.3 1,5,5 a1.5 3.x .5 5. 1§2 𝐀5 5𝐀 -0 007.0500", "de"),
    ("abc55 -5 a-5 x-5y 5-6 --5 _5 ä5 5ä 1.2.3 1,5,5 a1.5 3.x .5 5. 1§2 𝐀5 5𝐀 -0 007.0500", "en"),
    ("Zahl ٣ x ١٢ y ２ z १०.५ und -٣ ١,٥", "de"), ("[pitch ١٢] x [pause ١٢ms] [yes ٢] [speed ٢.٥] y", "en"),
    ("[[[[]]]] [yes yes]", "en"), ("Hallo [pause 800ms] Reisender", "auto"), ("Das ist ein Haus", "auto"),
    ("This is a house", "auto"), ("Grüße 3 & 4", "auto"), ("ABC def GHI jk", "en"),
]
out["parse"] = [{"text": t, "lang": l, "items": [item_dict(i) for i in textproc.parse(t, l)]}
                for t, l in PARSE_CASES]
out["detect_lang"] = [{"text": t, "lang": textproc.detect_lang(t)} for t in
                      ["Das ist ein Haus", "This is a house", "Grüße", "", "hello", "ja nein", "ok", "the und",
                       "Heute kostet das Brot", "I have emeralds"]]

# ------------------------------------------------------------------- syllabification
WORDS = ["Hallo", "Reisender", "Smaragde", "Bibliothekar", "Brot", "Zombie", "Straße", "Schmied", "verlassen",
         "Dorfbewohner", "hello", "villager", "trade", "emerald", "night", "the", "make", "table", "hm", "mmm",
         "pst", "Brr", "hmm", "psst", "über", "schön", "Haus", "Eis", "sehr", "Schiff", "café", "naïve",
         "don't", "Ñandú", "Œuvre", "queen", "knight", "whale", "write", "enough", "through", "thought",
         "Zwiebel", "Spaß", "Strumpf", "Knoten", "Vogel", "Käse", "Möhre", "Tschüss", "Mädchen", "Frühstück",
         "Katze", "quick", "Zzz", "ok", "I", "a", "x", "yes", "my", "yellow", "beautiful", "people", "Freund",
         "teuer", "Äpfel", "Willkommen", "Fremder", "Guten", "Tag", "Reisende", "Handel", "handeln",
         "Möchtest", "frische", "Ei", "Boot", "Meer", "Ahnung", "Uhr", "Lehrer", "Hähne", "Beruf",
         "entscheiden", "Empfang", "Mißerfolg", "predict", "rewrite", "contain", "Ring", "Bank", "Junge",
         "Chor", "Pfeffer", "Rhythmus", "Thema", "Sprache", "Stein", "Qualität", "Xylophon", "Yacht", "yes",
         "weigh", "high", "ghost", "wrong", "who", "what", "ocean", "little", "bottle", "rose", "rice", "ice"]
out["syllabify"] = []
for lang in ("de", "en"):
    for w in WORDS:
        out["syllabify"].append({"word": w, "lang": lang, "g2p": [list(p) for p in g2p(w, lang)],
                                 "syls": [syl_dict(s) for s in syllabify(w, lang)],
                                 "syls_fw": [syl_dict(s) for s in syllabify(w, lang, function_word=True)]})

# ----------------------------------------------------------------------------- filters
def lst(a):
    return np.asarray(a, dtype=float).tolist()


filters = {"butter": [], "res": [], "anti": [], "lowpass1": [], "dcblock": {}}
fcs = set()
for v in VOICES.values():
    if v.source_hp > 0:
        fcs.add((6, v.source_hp * v.base_f0))
    fcs.add((2, 350.0 * v.tract))
for sr in (44100, 22050, 48000, 16000):
    for order, fc in sorted(fcs):
        filters["butter"].append({"order": order, "fc": fc, "sr": sr, "sos": lst(_highpass2(fc, sr, order=order))})
for order, wn in [(2, 0.05), (4, 0.2), (6, 0.5), (8, 0.8), (6, 0.001), (2, 0.9)]:
    from scipy.signal import butter
    filters["butter"].append({"order": order, "fc": wn * 22050.0, "sr": 44100,
                              "sos": lst(butter(order, wn, btype="highpass", output="sos"))})
for f, bw in [(500.0, 100.0), (30.0, 5.0), (3000.0, 400.0), (20000.0, 100.0), (880.0, 260.0), (1665.5, 311.0)]:
    for sr in (44100, 16000):
        filters["res"].append({"f": f, "bw": bw, "sr": sr, "sos": lst(_res(np.array([f]), np.array([bw]), sr)[0])})
        filters["anti"].append({"f": f, "bw": bw, "sr": sr, "sos": lst(_anti(np.array([f]), np.array([bw]), sr)[0])})
for fc in (10.0, 241.0, 3600.0, 17700.0, 30000.0):
    filters["lowpass1"].append({"fc": fc, "sr": 44100, "sos": lst(_lowpass1(np.array([fc]), 44100)[0])})
for sr in (44100, 22050):
    filters["dcblock"][str(sr)] = lst(_dcblock(sr))
out["filters"] = filters

# -------------------------------------------------------------------------------- events
out["events"] = []
for name, nv in VARIANTS.items():
    for variant in (-1, 0, 1, 2, 3, 4, 5):
        for seed in (0, 7):
            out["events"].append({"name": name, "variant": variant, "seed": seed,
                                  "units": [unit_dict(u) for u in event_units(name, variant, seed)]})

# ------------------------------------------------- event refinements (events.event_fit.json)
from villagertts import events as _events  # noqa: E402

FIT = {
    "ambient:0": [{"dur": 1.2, "gap": 0.05, "onset_dur": 0.08, "pitch": -1.5, "glide": 1.3, "energy": 0.7,
                   "voicing": 0.8, "breath": 0.9, "growl": 0.2, "creak": 0.1, "grit": 2.0}],
    "yes:1": [{"pitch": 1.0}, {"glide": 0.7, "dur": 0.8}, {"energy": 1.4, "gap": 0.2, "grit": 0.5}],
    "celebrate:0": [{"dur": 1.1}, {"pitch": 0.5}, {"onset_dur": 0.1}, {"creak": 0.3}],
    "hurt:3": [{"voicing": 0.4, "breath": 1.5}],
    "no:2": [{"pitch": 2.0, "glide": 1.0}],
    "death:0": [{"dur": 0.9}],
}
_events._FIT = FIT
out["events_fit"] = {"fit": FIT, "units": []}
for key in FIT:
    name, v = key.split(":")
    for variant in (int(v), int(v) + VARIANTS[name]):
        out["events_fit"]["units"].append(
            {"name": name, "variant": variant, "seed": 3,
             "units": [unit_dict(u) for u in event_units(name, variant, 3)]})
out["events_fit"]["explicit"] = {
    "name": "yes", "variant": 0, "seed": 0, "overrides": [{"dur": 1.5}, {"gap": 0.3}],
    "units": [unit_dict(u) for u in event_units("yes", 0, 0, overrides=[{"dur": 1.5}, {"gap": 0.3}])]}
out["events_fit"]["explicit_empty"] = [unit_dict(u) for u in event_units("yes", 0, 0, overrides=[])]
_events._FIT = None  # back to lazily loading villagertts/event_fit.json

# ---------------------------------------------------------------------- plans / layout
PLANS = [
    ("Rrr, ich rieche Rauch... Brr; wirklich: genau!", "zombie", {}), ("Ich rieche Rauch", "zombie-baby", {}),
    ("Hallo? Hallo! Hallo, hallo; hallo: hallo…", "elder", {}), ("Do you like my red car? Yes, I do!", "nitwit", {}),
    ("Das ist ein sehr langer Satz mit vielen Wörtern, damit die Melodie über mehrere Silben wandert. "
     "Dann kommt noch ein zweiter Satz! Und ein dritter?", "trader", {}),
    ("[volume 0.5] leise [volume 1.5] laut [reset] normal [pitch -5] tief [speed 0.5] langsam", "villager", {}),
    ("[yes] [yes] [no 1] [hurt] [death] [trade 2] [celebrate 1] [ambient 2]", "baby", {"seed": 3}),
    ("Hmm. Hm! mmm? pst", "hoch", {"pitch": 2.5, "speed": 0.7}),
    ("one two three four five six seven eight nine ten eleven twelve", "tief", {"seed": 11}),
    ("Hallo\nneue Zeile\n\nund noch eine", "villager", {"speed": 2.0}),
    ("*" , "villager", {}), ("...", "villager", {}), ("[pause 100ms]", "villager", {}),
    ("Hallo " * 120, "villager", {}), ("lang " * 60 + "[pause 2s] " + "kurz " * 60, "villager", {"speed": 0.6}),
    ("Hallo Welt", "villager", {"speed": 8.0}), ("Hallo Welt", "villager", {"speed": 0.1}),
    ("[yes 1e30] [no -1] [hurt 7] [celebrate -3] [ambient 2.9]", "villager", {}),
]
out["plans"] = []
for text, voice, kw in PLANS:
    tts = VillagerTTS(voice=voice, seed=kw.get("seed", 0), speed=kw.get("speed", 1.0), pitch=kw.get("pitch", 0.0))
    lang = textproc.detect_lang(text)
    items = textproc.parse(text, lang)
    units = prosody.plan(items, tts.voice, lang, seed=tts.seed, pitch=tts.pitch, volume=1.0)
    rate = max(0.25, tts.voice.speed * tts.speed)
    chunks = Engine.layout(units, tts.voice, rate)
    ent = {"text": text, "voice": voice, "opts": kw, "lang": lang, "n_items": len(items),
           "units": [unit_dict(u) for u in units], "chunks": []}
    for tr, t_end, tl in chunks:
        ch = tr.finalize()
        ent["chunks"].append({"n": tr.n, "end": t_end, "timeline": [[l, s, e] for l, s, e in tl],
                              "sums": {k: float(np.sum(v)) for k, v in ch.items()},
                              "maxabs": {k: float(np.max(np.abs(v))) for k, v in ch.items()}})
    out["plans"].append(ent)

# ------------------------------------------------------------ random texts (differential fuzzing)
import random  # noqa: E402

_rng = random.Random(20261019)
_WORDS = ["Hallo", "Welt", "Smaragde", "Brot", "Äpfel", "über", "Straße", "SEHR", "gut", "I", "a", "the", "and",
          "hello", "villager", "trade", "emerald", "night", "Zombie", "Dorf", "ich", "du", "habe", "nicht", "ja",
          "nein", "yes", "no", "x", "Zzz", "hm", "mmm", "pst", "brr", "Schmied", "Bibliothekar", "naïve", "café",
          "don't", "l'été", "Ñandú", "Œuvre", "ÉCOLE", "ÄÖÜ", "ß", "Quatsch", "knight", "whale", "write",
          "weigh", "Freund", "Geschäft", "Müller", "Frühstück", "Yacht", "Xylophon", "Rhythmus", "über-",
          "co-op", "e-mail", "ok", "OK", "ABC", "a1", "x2y", "3D", "B2B"]
_PUNCT = [".", ",", "!", "?", "...", ";", ":", "—", "–", "!?", "?!", "…", "!!!", "\n", "\n\n", " - ", "(", ")", '"', "«", "»"]
_NUMS = ["0", "7", "21", "100", "1999", "12345", "3,5", "2.75", "-4", "-0,5", "1000000", "007", "12.5.2024", "1,000", "99999999999"]
_TAGS = ["[yes]", "[no 2]", "[hurt]", "[death]", "[trade 1]", "[celebrate]", "[ambient]", "[pause 200ms]", "[pause 1.5s]",
         "[pause]", "[pitch +4]", "[pitch -3]", "[speed 1.4]", "[speed 0.6]", "[volume 0.5]", "[volume 1.5]", "[reset]",
         "[ja]", "[aua]", "[wat]", "[ yes ]", "[YES 1]", "[tempo 2]", "[ton 3]", "[energy 0.7]"]
_SYMS = ["&", "%", "+", "=", "*stark*", "_u_", "#tag", "https://x.y/z", "a@b.de", "www.test.de/x", "😀", "日本", "Привет", "\t", "  "]
out["fuzz"] = []
for i in range(130):
    parts = []
    for _ in range(_rng.randint(1, 14)):
        r = _rng.random()
        parts.append(_rng.choice(_WORDS) if r < 0.5 else _rng.choice(_PUNCT) if r < 0.65 else _rng.choice(_NUMS) if r < 0.75
                     else _rng.choice(_TAGS) if r < 0.9 else _rng.choice(_SYMS))
    text = _rng.choice([" ", " ", "", "  "]).join(parts) if _rng.random() < 0.15 else " ".join(parts)
    voice = _rng.choice(list(VOICES))
    seed = _rng.choice([0, 0, 1, 7, 42])
    kw = {"pitch": _rng.choice([0.0, 0.0, 3.0, -4.5]), "speed": _rng.choice([1.0, 1.0, 1.5, 0.7])}
    tts = VillagerTTS(voice=voice, seed=seed, speed=kw["speed"], pitch=kw["pitch"])
    lang = textproc.detect_lang(text)
    items = textproc.parse(text, lang)
    units = prosody.plan(items, tts.voice, lang, seed=seed, pitch=kw["pitch"], volume=1.0)
    chunks = Engine.layout(units, tts.voice, max(0.25, tts.voice.speed * kw["speed"]))
    out["fuzz"].append({"text": text, "voice": voice, "seed": seed, "opts": kw, "lang": lang,
                        "items": [item_dict(i) for i in items], "units": [unit_dict(u) for u in units],
                        "n": [tr.n for tr, _, _ in chunks], "end": [e for _, e, _ in chunks]})

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "unit_ref.json"), "w", encoding="utf-8") as fh:
    json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
print("unit_ref.json geschrieben:", {k: len(v) for k, v in out.items()})
