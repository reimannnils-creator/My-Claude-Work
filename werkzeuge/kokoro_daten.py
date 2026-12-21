"""Erzeugt mit dem frei verfügbaren Kokoro-Modell (Apache 2.0) saubere englische Trainingssprache.

Aufruf: python werkzeuge/kokoro_daten.py --modell model_quantized.onnx --stimmen voices.npz \
          --texte meta.jsonl --out kokoro_roh --stimme am_michael:1800 --stimme am_adam:1800 --procs 4
Ergebnis: <out>/<stimme>/<id>.wav (24 kHz) und <out>/kokoro.jsonl (id, voice, text, speed).
"""
import argparse
import json
import os
import random
import sys
import wave
from multiprocessing import Pool

import numpy as np

K = None


def _init(modell, stimmen):
    global K
    import onnxruntime as ort
    from kokoro_onnx import Kokoro
    so = ort.SessionOptions()
    so.intra_op_num_threads = 1
    so.log_severity_level = 3
    K = Kokoro.from_session(ort.InferenceSession(modell, so, providers=["CPUExecutionProvider"]), stimmen)


def _job(a):
    uid, voice, txt, speed, pfad = a
    if os.path.exists(pfad):
        return json.dumps({"id": uid, "voice": voice, "text": txt, "speed": speed}, ensure_ascii=False)
    try:
        w, sr = K.create(txt, voice=voice, speed=speed, lang="en-us")
    except Exception as e:
        print("Fehler", uid, e, file=sys.stderr, flush=True)
        return None
    w = np.asarray(w, np.float32)
    if sr != 24000 or len(w) < 24000:
        return None
    pcm = (np.clip(w, -1, 1) * 32767).astype(np.int16)
    with wave.open(pfad + ".tmp", "wb") as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(sr); f.writeframes(pcm.tobytes())
    os.replace(pfad + ".tmp", pfad)
    return json.dumps({"id": uid, "voice": voice, "text": txt, "speed": speed}, ensure_ascii=False)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--modell", required=True)
    ap.add_argument("--stimmen", required=True)
    ap.add_argument("--texte", required=True, help="meta.jsonl mit englischen Sätzen (Feld text, lang=en)")
    ap.add_argument("--out", required=True)
    ap.add_argument("--stimme", action="append", required=True, help="name:anzahl, mehrfach")
    ap.add_argument("--procs", type=int, default=4)
    ap.add_argument("--offset", type=int, default=0, help="so viele Sätze am Anfang überspringen (bereits verwendete)")
    ap.add_argument("--tempo", default="0.95,1.2", help="zufällige Sprechgeschwindigkeit von,bis")
    a = ap.parse_args()
    lo, hi = [float(x) for x in a.tempo.split(",")]
    texte, seen = [], set()
    for l in open(a.texte):
        m = json.loads(l)
        t = (m.get("text") or "").strip()
        if m.get("lang") == "en" and 50 <= len(t) <= 220 and t.isascii() and t.lower() not in seen:
            seen.add(t.lower())
            texte.append(t)
    random.Random(7).shuffle(texte)
    print(len(texte), "verschiedene Sätze verfügbar", flush=True)
    jobs, pos = [], a.offset
    for sv in a.stimme:
        v, n = sv.split(":")
        n = int(n)
        os.makedirs(os.path.join(a.out, v), exist_ok=True)
        rng = random.Random(hash(v) % 1000)
        for k, t in enumerate(texte[pos:pos + n]):
            uid = "k_%s_%05d" % (v.split("_")[-1], k)
            jobs.append((uid, v, t, round(rng.uniform(lo, hi), 2), os.path.join(a.out, v, uid + ".wav")))
        pos += n  # jede Stimme bekommt andere Sätze
    random.Random(3).shuffle(jobs)
    ok = 0
    with Pool(a.procs, initializer=_init, initargs=(a.modell, a.stimmen)) as pool, open(os.path.join(a.out, "kokoro.jsonl"), "a") as f:
        for i, r in enumerate(pool.imap_unordered(_job, jobs, chunksize=4)):
            if r:
                f.write(r + "\n"); ok += 1
            if i % 100 == 0:
                f.flush(); print(i, "/", len(jobs), "fertig:", ok, flush=True)
    print("FERTIG", ok, "von", len(jobs))


if __name__ == "__main__":
    main()
