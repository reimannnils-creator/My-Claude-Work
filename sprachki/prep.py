"""Datenaufbereitung: Thorsten-Voice (neutral + 7 Emotionen, CC0) und HUI-Audio-Corpus-German (113 Sprecher).

Aufruf: python -m sprachki.prep --raw <ordner mit parquet> --hui <others_Clean.zip> --out <datenordner>
"""
import argparse
import glob
import io
import json
import os
import zipfile
from multiprocessing import Pool

import numpy as np

from . import audio, text

EMO_MAP = {"neutral": 0, "amused": 1, "angry": 2, "disgusted": 3, "drunk": 4, "sleepy": 5, "surprised": 6, "whisper": 7}
OUT = None


def _process(wav, sr, txt):
    wav = audio.resample(wav, sr)
    wav = audio.trim_silence(wav)
    dur = len(wav) / audio.SR
    if not (1.0 <= dur <= 10.0):
        return None
    wav = wav / (np.abs(wav).max() + 1e-6) * 0.9
    ph = text.phonemize(txt)
    ids = text.to_ids(ph)
    mel = audio.log_mel(wav)
    n_ph = (len(ids) - 1) // 2
    if n_ph < 4 or mel.shape[1] < len(ids) * 1.15 or not (4.0 <= n_ph / dur <= 26.0):
        return None
    return mel, ids, ph, dur


def _save(uid, spk, emo, res, txt):
    mel, ids, ph, dur = res
    np.save(os.path.join(OUT, "mels", uid + ".npy"), mel.astype(np.float16))
    return {"id": uid, "spk": spk, "emo": emo, "ids": ids, "frames": int(mel.shape[1]), "dur": round(dur, 2), "text": txt, "ph": ph}


def job_parquet(args):
    import pyarrow.parquet as pq
    import soundfile as sf
    path, rg = args
    rows = pq.ParquetFile(path).read_row_group(rg).to_pylist()
    out = []
    for r in rows:
        if str(r.get("microphone", "")).startswith("bad"):
            continue
        emo = EMO_MAP[r["style"].split("|")[0].strip()]
        try:
            wav, sr = sf.read(io.BytesIO(r["audio"]["bytes"]), dtype="float32", always_2d=True)
            res = _process(wav.mean(1), sr, r["text"])
        except Exception:
            res = None
        if res:
            out.append(_save("tv_" + r["id"][:36] + "_" + r["id"][-6:], "thorsten", emo, res, r["text"]))
    return out


def job_hui(args):
    import soundfile as sf
    zpath, spk, items = args
    z = zipfile.ZipFile(zpath)
    out = []
    for k, (name, txt) in enumerate(items):
        try:
            wav, sr = sf.read(io.BytesIO(z.read(name)), dtype="float32", always_2d=True)
            res = _process(wav.mean(1), sr, txt)
        except Exception:
            res = None
        if res:
            out.append(_save("hui_%s_%05d" % ("".join(ch for ch in spk if ch.isalnum())[:16], k) + "_" + str(abs(hash(name)) % 10**6), spk, 0, res, txt))
    return out


def main():
    global OUT
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", required=True)
    ap.add_argument("--hui", default="")
    ap.add_argument("--out", required=True)
    ap.add_argument("--max_per_spk", type=int, default=700)
    ap.add_argument("--min_per_spk", type=int, default=20)
    ap.add_argument("--procs", type=int, default=4)
    a = ap.parse_args()
    OUT = a.out
    os.makedirs(os.path.join(OUT, "mels"), exist_ok=True)
    import pyarrow.parquet as pq
    jobs_p = []
    for p in sorted(glob.glob(os.path.join(a.raw, "*.parquet"))):
        jobs_p += [(p, i) for i in range(pq.ParquetFile(p).metadata.num_row_groups)]
    jobs_h = []
    if a.hui:
        z = zipfile.ZipFile(a.hui)
        names = set(z.namelist())
        per = {}
        for n in sorted(names):
            if n.endswith("metadata.csv"):
                spk, book = n.split("/")[:2]
                for line in z.read(n).decode("utf8", "replace").splitlines():
                    if "|" in line:
                        fid, txt = line.split("|", 1)
                        w = "%s/%s/wavs/%s.wav" % (spk, book, fid)
                        if w in names and txt.strip():
                            per.setdefault(spk, []).append((w, txt.strip()))
        rng = np.random.default_rng(0)
        for spk, items in per.items():
            if len(items) < a.min_per_spk:
                continue
            idx = rng.permutation(len(items))[: a.max_per_spk]
            items = [items[i] for i in sorted(idx)]
            for s in range(0, len(items), 100):
                jobs_h.append((a.hui, spk, items[s:s + 100]))
    meta = []
    with Pool(a.procs, initializer=_init, initargs=(OUT,)) as pool:
        for i, res in enumerate(pool.imap_unordered(job_parquet, jobs_p)):
            meta += res
            if i % 20 == 0:
                print("parquet", i, len(jobs_p), len(meta), flush=True)
        for i, res in enumerate(pool.imap_unordered(job_hui, jobs_h)):
            meta += res
            if i % 20 == 0:
                print("hui", i, len(jobs_h), len(meta), flush=True)
    meta.sort(key=lambda m: m["id"])
    # Mel-Statistik
    rng = np.random.default_rng(1)
    s = [np.load(os.path.join(OUT, "mels", meta[i]["id"] + ".npy")).astype(np.float32).ravel() for i in rng.permutation(len(meta))[:1500]]
    s = np.concatenate(s)
    stats = {"mel_mean": float(s.mean()), "mel_std": float(s.std())}
    spks = sorted({m["spk"] for m in meta}, key=lambda x: (x != "thorsten", x))
    json.dump({"stats": stats, "speakers": spks}, open(os.path.join(OUT, "info.json"), "w"), ensure_ascii=False)
    with open(os.path.join(OUT, "meta.jsonl"), "w") as f:
        for m in meta:
            f.write(json.dumps(m, ensure_ascii=False) + "\n")
    print("fertig", len(meta), "Äußerungen", round(sum(m["dur"] for m in meta) / 3600, 1), "h", len(spks), "Sprecher", stats)


def _init(out):
    global OUT
    OUT = out


if __name__ == "__main__":
    main()
