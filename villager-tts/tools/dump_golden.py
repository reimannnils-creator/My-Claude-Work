"""Dump reference data (plan, control tracks, audio statistics) for cross-checking other ports.

    python tools/dump_golden.py -o web/tests/golden.json

Everything up to the control tracks is deterministic and must agree *exactly* in a port; the
audio itself uses a different noise generator, so only statistics are compared there.
"""

from __future__ import annotations

import argparse
import dataclasses
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from villagertts import VOICES, VillagerTTS, prosody, textproc  # noqa: E402
from villagertts.analysis import pitch_track  # noqa: E402
from villagertts.calibrate import CENTERS, ltas_bands  # noqa: E402
from villagertts.engine import VillagerTTS as Engine  # noqa: E402
from villagertts.phones import CODAS, HUM_SHAPE, MURMUR_SHAPE, ONSETS, VOWELS  # noqa: E402
from villagertts.tracks import FRAME_S  # noqa: E402

CASES = [
    dict(text="Hallo Reisender! Ich habe frische Smaragde für dich."),
    dict(text="Hello traveler! Would you like to trade?"),
    dict(text="Hast du Brot? Nein... Das ist zu teuer, mein Freund."),
    dict(text="[ambient 0] [yes 1] [no 2] [hurt 3] [trade 1] [death] [celebrate]"),
    dict(text="Heute kostet das Brot 3 Smaragde, zwei Äpfel 5,5! [pause 400ms] [pitch +3] SEHR GUT "
              "[speed 1.5] schnell [reset] ok"),
    dict(text="Hallo Reisender, hast du Brot?", voice="baby"),
    dict(text="Hallo Reisender, hast du Brot?", voice="zombie"),
    dict(text="hm hmm mmm pst brr Zzz", voice="villager"),
    dict(text="Willkommen in meinem Dorf!", speed=1.5, pitch=-3.0),
    dict(text="Guten Tag, Fremder", seed=7, voice="trader"),
]


TRACK_CASES = {0, 2, 5, 6}      # full control tracks only for these (keeps the file small)


def r(a, nd=4):
    return [round(float(x), nd) for x in a]


def unit_dict(u):
    d = dataclasses.asdict(u)
    d["contour"] = [[round(f, 6), round(p, 6)] for f, p in d["contour"]]
    for k in ("energy", "dur", "growl", "breath", "creak", "voicing", "grit", "pause", "gap_after",
              "rate"):
        d[k] = round(float(d[k]), 6)
    return d


def item_dict(i):
    return {"kind": i.kind, "name": i.name, "value": i.value, "end": i.end,
            "words": [{"text": w.text, "punct": w.punct, "caps": w.caps, "emph": w.emph} for w in i.words]}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("-o", "--out", default="web/tests/golden.json")
    a = ap.parse_args()

    out = {
        "frame_s": FRAME_S,
        "voices": {k: v.to_dict() for k, v in VOICES.items()},
        "tables": {
            "vowels": {k: list(v) for k, v in VOWELS.items()},
            "hum_shape": list(HUM_SHAPE),
            "murmur_shape": list(MURMUR_SHAPE),
            "onsets": {k: dataclasses.asdict(v) for k, v in ONSETS.items()},
            "codas": {k: dataclasses.asdict(v) for k, v in CODAS.items()},
        },
        "ltas_centers": r(CENTERS, 3),
        "cases": [],
    }
    for k_case, case in enumerate(CASES):
        voice_name = case.get("voice", "villager")
        tts = VillagerTTS(voice=voice_name, seed=case.get("seed", 0), speed=case.get("speed", 1.0),
                          pitch=case.get("pitch", 0.0))
        text = case["text"]
        lang = textproc.detect_lang(text)
        items = textproc.parse(text, lang)
        voice = tts.voice
        units = prosody.plan(items, voice, lang, seed=tts.seed, pitch=tts.pitch, volume=1.0)
        rate = max(0.25, voice.speed * tts.speed)
        chunks = Engine.layout(units, voice, rate)
        tr, t_end, timeline = chunks[0]
        ch = tr.finalize()
        sp = tts.synthesize(text)
        x = sp.samples.astype(float)
        tt, f0 = pitch_track(x, sp.sr)
        voiced = f0[f0 > 0]
        out["cases"].append({
            "input": case, "lang": lang,
            "items": [item_dict(i) for i in items],
            "units": [unit_dict(u) for u in units],
            "timeline": [[l, round(s, 6), round(e, 6)] for l, s, e in sp.timeline],
            "n_chunks": len(chunks),
            "tracks": {"n": tr.n, "end": round(t_end, 6),
                       "channels": {k: r(v) for k, v in ch.items()} if k_case in TRACK_CASES else None},
            "audio": {"duration": round(sp.duration, 4), "sr": sp.sr,
                      "ltas": r(ltas_bands(x, sp.sr), 2),
                      "f0_median": round(float(np.median(voiced)), 2) if len(voiced) else 0.0,
                      "rms": round(float(np.sqrt(np.mean(x ** 2))), 4)},
        })
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    with open(a.out, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"{a.out}: {os.path.getsize(a.out) / 1024:.0f} KB, {len(out['cases'])} Fälle")


if __name__ == "__main__":
    main()
