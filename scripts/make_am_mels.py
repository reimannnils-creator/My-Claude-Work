#!/usr/bin/env python
"""Vorhergesagte Mels des Akustikmodells (AM) für alle Äusserungen des TTS-Datensatzes erzeugen.

    nice -n 10 env OMP_NUM_THREADS=1 python scripts/make_am_mels.py [--ckpt CKPT] [--out DIR] [--threads 1]

Zweck: Der Vokoder wird auf echten Mels trainiert, bekommt aber später die glatteren AM-Mels. Mit
``train_vocoder --mel-source <out>`` wird er darauf feingetunt (docs/TTS_VOKODER.md §4).

Je Äusserung: Referenzdauern (``dur.u16``, Teacher-Forcing der Dauern), aber Pitch/stimmhaft/Energie **vom AM vorhergesagt**
(``AcousticModel.forward(..., teacher_forcing=False)``), kein Rauschen. Die Ausgabe hat genau ``n_frames`` Frames je Äusserung.

Ausgabe (``$STIMME_DATA/runs/am_mels`` bzw. ``--out``; erst in ``<out>.partial`` geschrieben, am Ende umbenannt):
  mel.f16    float16 [Σ n_frames, 80], gleiches ``mel_offset``-Layout wie ``tts/mel.f16`` (rohes, denormalisiertes Log-Mel)
  valid.u8   1 Byte je Manifest-Zeile: 1 = berechnet, 0 = Aligner-ok=False / fehlende oder inkonsistente Dauern (dort Mel = 0)
  f0.f16     float16 [Σ n_frames] vorhergesagtes F0 in Hz (0 = stimmlos)
  meta.json  Checkpoint, Schritt, Anzahlen, Qualitätszahlen (Mel-L1 je Split gegen tts/mel.f16)
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
import time
from pathlib import Path

os.environ.setdefault("OMP_WAIT_POLICY", "PASSIVE")

import numpy as np  # noqa: E402
import torch  # noqa: E402

from stimme.config import RUNS, TTS, TTS_DATA  # noqa: E402
from stimme.tts.data import build_ids_cache, read_manifest  # noqa: E402
from stimme.tts.model import load_acoustic_model  # noqa: E402


def plan_buckets(lengths: np.ndarray, order: np.ndarray, max_frames: int, max_items: int) -> list[list[int]]:
    """Längensortierte Batches mit Obergrenze für ``Batchgrösse * längste Äusserung`` (Eingabe absteigend sortiert) (Padding-Budget)."""
    batches: list[list[int]] = []
    cur: list[int] = []
    for i in order:
        # absteigend sortiert: die erste Äusserung des Batches ist die längste (= Padding-Länge)
        if cur and ((len(cur) + 1) * int(lengths[cur[0]]) > max_frames or len(cur) >= max_items):
            batches.append(cur)
            cur = []
        cur.append(int(i))
    if cur:
        batches.append(cur)
    return batches


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--ckpt", default=str(RUNS / "am_main" / "ckpt_best.pt"), help="AM-Checkpoint (EMA-Gewichte)")
    ap.add_argument("--data", default=str(TTS_DATA), help="TTS-Datenverzeichnis")
    ap.add_argument("--out", default=str(RUNS / "am_mels"), help="Ausgabeverzeichnis")
    ap.add_argument("--lang", choices=["de", "en"], default="de", help="Text-Frontend (ID-Cache) der Daten; en: --data $STIMME_DATA/tts_en")
    ap.add_argument("--threads", type=int, default=1)
    ap.add_argument("--batch-frames", type=int, default=6000, help="Padding-Budget je Batch (Frames)")
    ap.add_argument("--max-items", type=int, default=32)
    ap.add_argument("--limit", type=int, default=0, help="nur die ersten N gültigen Äusserungen (Test)")
    ap.add_argument("--log-seconds", type=float, default=30.0)
    a = ap.parse_args(argv)

    torch.set_num_threads(a.threads)
    from stimme.tts.aligner import set_language

    set_language(a.lang)
    d = Path(a.data)
    out = Path(a.out)
    tmp = out.with_name(out.name + ".partial")
    if tmp.exists():
        shutil.rmtree(tmp)
    tmp.mkdir(parents=True)

    t_start = time.time()
    rows = read_manifest(d)
    n = len(rows)
    ids_map = build_ids_cache(d)
    dur = np.memmap(d / "dur.u16", dtype=np.uint16, mode="r")
    mel_ref = np.memmap(d / "mel.f16", dtype=np.float16, mode="r").reshape(-1, TTS.n_mels)
    total = int(mel_ref.shape[0])
    didx = {r["id"]: r for r in map(json.loads, (d / "dur_index.jsonl").read_text().splitlines()) if r}

    # --- Gültigkeit je Manifest-Zeile ---------------------------------------------------------------------------
    valid = np.zeros(n, dtype=np.uint8)
    why: dict[str, int] = {}
    for i, r in enumerate(rows):
        di, ids = didx.get(r["id"]), ids_map.get(r["id"])
        reason = None
        if di is None:
            reason = "keine_dauern"
        elif not di.get("ok", True):
            reason = "aligner_nicht_ok"
        elif ids is None or len(ids) != di["n"]:
            reason = "ids_laenge_ungleich_dauern"
        elif int(dur[di["offset"]:di["offset"] + di["n"]].sum(dtype=np.int64)) != r["n_frames"]:
            reason = "dauersumme_ungleich_frames"
        elif r["n_frames"] < 2:
            reason = "zu_kurz"
        if reason:
            why[reason] = why.get(reason, 0) + 1
        else:
            valid[i] = 1
    todo = np.flatnonzero(valid)
    if a.limit:
        todo = todo[:a.limit]
        valid[:] = 0
        valid[todo] = 1
    print(f"[am_mels] {n} Äusserungen, {len(todo)} gültig, ungültig: {why}", flush=True)

    # --- Modell -------------------------------------------------------------------------------------------------
    ck = torch.load(a.ckpt, map_location="cpu", weights_only=True)
    ts = ck.get("train_state", {}) or {}
    model = load_acoustic_model(a.ckpt)
    st = model.stats
    f0_mean, f0_std = float(st[0]), float(st[1])
    print(f"[am_mels] Checkpoint {a.ckpt} (Schritt {ts.get('step')}, {sum(p.numel() for p in model.parameters()) / 1e6:.1f} M Parameter), "
          f"Threads {torch.get_num_threads()}", flush=True)

    mel_mm = np.memmap(tmp / "mel.f16", dtype=np.float16, mode="w+", shape=(total, TTS.n_mels))
    f0_mm = np.memmap(tmp / "f0.f16", dtype=np.float16, mode="w+", shape=(total,))

    lengths = np.array([r["n_frames"] for r in rows])
    order = todo[np.argsort(-lengths[todo], kind="stable")]
    batches = plan_buckets(lengths, order, a.batch_frames, a.max_items)
    done_frames, done_utts, t0, t_log = 0, 0, time.time(), time.time()
    todo_frames = int(lengths[todo].sum())

    with torch.inference_mode():
        for batch in batches:
            nb = len(batch)
            nmax = max(didx[rows[i]["id"]]["n"] for i in batch)
            ids_t = torch.zeros((nb, nmax), dtype=torch.long)
            dur_t = torch.zeros((nb, nmax), dtype=torch.long)
            for b, i in enumerate(batch):
                di = didx[rows[i]["id"]]
                m = di["n"]
                ids_t[b, :m] = torch.from_numpy(ids_map[rows[i]["id"]].astype(np.int64))
                dur_t[b, :m] = torch.from_numpy(dur[di["offset"]:di["offset"] + m].astype(np.int64))
            o = model(ids_t, dur_t, teacher_forcing=False)
            mel_n = o["mel_post"].float()  # [B, T, 80] normiert
            mel_raw = mel_n * model.mel_std + model.mel_mean
            r = model.r
            voiced = (o["voiced_logit"] > 0).float()
            f0_z = (o["pitch"].float() * voiced).reshape(nb, -1)
            f0_hz = torch.exp(f0_z * f0_std + f0_mean) * voiced.reshape(nb, -1)
            for b, i in enumerate(batch):
                nf, off = rows[i]["n_frames"], rows[i]["mel_offset"]
                mel_mm[off:off + nf] = mel_raw[b, :nf].numpy().astype(np.float16)
                f0_mm[off:off + nf] = f0_hz[b, :nf].numpy().astype(np.float16)
            done_frames += int(lengths[batch].sum())
            done_utts += nb
            if time.time() - t_log > a.log_seconds:
                t_log = time.time()
                rate = done_frames / (t_log - t0)
                print(f"[am_mels] {done_utts}/{len(todo)} Äusserungen, {done_frames / todo_frames * 100:.1f} %, {rate:.0f} Frames/s, "
                      f"Rest ~{(todo_frames - done_frames) / rate / 60:.1f} min", flush=True)
    mel_mm.flush()
    f0_mm.flush()
    del mel_mm, f0_mm
    gen_s = time.time() - t0
    valid.tofile(tmp / "valid.u8")

    # --- Qualität: Mel-L1 gegen das echte Mel je Split ------------------------------------------------------------
    mel_new = np.memmap(tmp / "mel.f16", dtype=np.float16, mode="r").reshape(-1, TTS.n_mels)
    f0_new = np.memmap(tmp / "f0.f16", dtype=np.float16, mode="r")
    f0_ref = np.memmap(d / "f0.f16", dtype=np.float16, mode="r") if (d / "f0.f16").is_file() else None
    acc: dict[str, list[float]] = {}
    nonfinite = 0
    for i in todo:
        r = rows[i]
        o0, nf = r["mel_offset"], r["n_frames"]
        x = mel_new[o0:o0 + nf].astype(np.float32)
        y = mel_ref[o0:o0 + nf].astype(np.float32)
        nonfinite += int(~np.isfinite(x).all())
        s = acc.setdefault(r.get("split", "train"), [0.0, 0.0, 0.0, 0.0, 0.0, 0.0])  # Σ|Δ|, Σ Frames, Σ Std_x, Σ Std_y, Σ f0-Fehler(cent), Σ f0 n
        s[0] += float(np.abs(x - y).mean(1).sum())
        s[1] += nf
        s[2] += float(x.std(0).mean()) * nf   # Std über die Zeit (Überglättung: < Referenz)
        s[3] += float(y.std(0).mean()) * nf
        if f0_ref is not None:
            fp, fr = f0_new[o0:o0 + nf].astype(np.float32), f0_ref[o0:o0 + nf].astype(np.float32)
            both = (fp > 1) & (fr > 1)
            s[4] += float(np.abs(1200 * np.log2(fp[both] / fr[both])).sum())
            s[5] += int(both.sum())
    quality = {}
    for sp, s in acc.items():
        quality[sp] = dict(mel_l1=s[0] / s[1], gv_ratio=s[2] / s[3], frames=int(s[1]),
                           f0_abs_err_cent_voiced_both=(s[4] / s[5] if s[5] else None))
    # konsistentes Layout: ungültige Äusserungen sind Nullen
    meta = dict(ckpt=str(a.ckpt), ckpt_step=ts.get("step"), ema=True, n_utterances=n, n_valid=int(valid.sum()),
                invalid_reasons=why, total_frames=total, generate_seconds=gen_s, frames_per_second=done_frames / gen_s,
                nonfinite_utterances=nonfinite, quality=quality, batch_frames=a.batch_frames,
                teacher_forcing=dict(durations=True, pitch=False, energy=False), noise=0.0)
    (tmp / "meta.json").write_text(json.dumps(meta, indent=1, ensure_ascii=False))
    if out.exists():
        shutil.rmtree(out)
    tmp.replace(out)
    print(f"[am_mels] fertig in {(time.time() - t_start) / 60:.1f} min (Erzeugung {gen_s / 60:.1f} min) -> {out}", flush=True)
    print(json.dumps(quality, indent=1), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
