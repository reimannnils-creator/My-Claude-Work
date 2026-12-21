"""Objektive Bewertung: synthetisiert Testsätze und misst die Verständlichkeit mit einem Spracherkenner
(faster-whisper), dazu Stimm-Ähnlichkeit und Rechengeschwindigkeit.

Aufruf: python werkzeuge/bewertung.py --modell modell/ --aus bewertung/ [--whisper small]
"""
import argparse
import json
import os
import re
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from sprachki import audio  # noqa: E402
from sprachki.runtime import SprachKI, speichere_wav  # noqa: E402

SAETZE = [
    "Guten Morgen, wie hast du heute geschlafen?",
    "Der Zug nach München fährt in zehn Minuten von Gleis sieben ab.",
    "Ich habe gestern einen wirklich spannenden Film im Kino gesehen.",
    "Kannst du mir bitte sagen, wo der nächste Supermarkt ist?",
    "Das Wetter wird morgen sonnig, aber am Abend kann es regnen.",
    "Wissenschaftler haben eine neue Methode zur Speicherung von Energie entwickelt.",
    "Bitte vergiss nicht, die Tür abzuschließen, wenn du gehst.",
    "Wir treffen uns um acht Uhr vor dem alten Rathaus.",
]


SAETZE_EN = [
    "Good morning, how did you sleep last night?",
    "The train to London leaves from platform seven in ten minutes.",
    "I saw a really exciting film at the cinema yesterday.",
    "Could you please tell me where the nearest supermarket is?",
    "Tomorrow will be sunny, but it may rain in the evening.",
    "Scientists have developed a new way to store energy for a long time.",
    "Please do not forget to lock the door when you leave.",
    "We will meet at eight o'clock in front of the old town hall.",
]


def norm(s):
    s = s.lower().replace("ß", "ss")
    return re.sub(r"[^a-zäöü0-9 ]", "", s).split()


def wer(ref, hyp):
    r, h = norm(ref), norm(hyp)
    d = np.zeros((len(r) + 1, len(h) + 1), dtype=int)
    d[:, 0] = np.arange(len(r) + 1)
    d[0, :] = np.arange(len(h) + 1)
    for i in range(1, len(r) + 1):
        for j in range(1, len(h) + 1):
            d[i, j] = min(d[i - 1, j] + 1, d[i, j - 1] + 1, d[i - 1, j - 1] + (r[i - 1] != h[j - 1]))
    return d[len(r), len(h)], len(r)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--modell", required=True)
    ap.add_argument("--aus", required=True)
    ap.add_argument("--whisper", default="small")
    ap.add_argument("--schritte", type=int, default=16)
    ap.add_argument("--sprache", default="en", help="en oder de (Testsätze und Erkennung)")
    ap.add_argument("--n", type=int, default=4, help="Sätze je Stimme/Emotion")
    a = ap.parse_args()
    os.makedirs(a.aus, exist_ok=True)
    ki = SprachKI(a.modell)
    from faster_whisper import WhisperModel
    asr = WhisperModel(a.whisper, device="cpu", compute_type="int8", cpu_threads=2)
    saetze = SAETZE_EN if a.sprache == "en" else SAETZE
    basis = "Alex" if "Alex" in ki.stimmen() else "Thorsten"
    faelle = [(v, "neutral") for v in ki.stimmen()] + [(basis, e) for e in ki.emotionen()[1:]]
    res, t_syn, t_audio = {}, 0.0, 0.0
    for stimme, emo in faelle:
        err = tot = 0
        sims = []
        for k, satz in enumerate(saetze[: a.n]):
            t0 = time.time()
            wav = ki.sprich(satz, stimme, emo, schritte=a.schritte, seed=k, sprache=a.sprache)
            t_syn += time.time() - t0
            t_audio += len(wav) / audio.SR
            path = os.path.join(a.aus, "%s_%s_%d.wav" % (stimme, emo, k))
            speichere_wav(path, wav)
            segs, _ = asr.transcribe(audio.resample(wav, audio.SR, 16000), language=a.sprache, beam_size=3)
            hyp = " ".join(s.text for s in segs)
            e, n = wer(satz, hyp)
            err += e
            tot += n
            sims.append(float(ki.klone(path) @ ki.voices[stimme]))
        res["%s/%s" % (stimme, emo)] = {"wer": round(err / tot, 3), "stimm_aehnlichkeit": round(float(np.mean(sims)), 3)}
        print(stimme, emo, res["%s/%s" % (stimme, emo)], flush=True)
    res["_gesamt"] = {"wer": round(float(np.mean([v["wer"] for v in res.values()])), 3),
                      "echtzeitfaktor": round(t_audio / t_syn, 1), "schritte": a.schritte}
    print(res["_gesamt"])
    json.dump(res, open(os.path.join(a.aus, "ergebnis.json"), "w"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
