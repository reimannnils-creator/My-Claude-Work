#!/usr/bin/env python
"""Bereitet den STT-Datensatz auf (MLS Deutsch -> uint8-Log-Mel + Manifeste).

Eingabe:  $STIMME_DATA/raw/mls_de/{train-000NN,dev,test}.parquet
Ausgabe:  $STIMME_DATA/stt/{fbank.u8, train.jsonl, dev.jsonl, test.jsonl, meta.json, prepare.log}

Arbeitsweise: Die Parquet-Dateien werden in Einheiten aus je ``--rg-per-unit`` Row-Groups zerlegt; jede Einheit
wird unabhängig verarbeitet (Teildateien in ``stt/parts/``, Fertig-Marker = ``*.json``) -> resume-fähig.
Danach fügt ein Merge-Schritt alles zu ``fbank.u8`` (Reihenfolge: train, dev, test) zusammen und schreibt die Manifeste.

Beispiel (Hintergrund, nice):
    scripts/run_bg.sh stt_prepare 2 nice -n 10 /home/user/.venv-stimme/bin/python scripts/prepare_stt_data.py
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
import multiprocessing as mp
import os
import shutil
import sys
import time
from datetime import datetime
from pathlib import Path

import numpy as np

TRAIN_SHARDS = ["train-00004", "train-00017", "train-00030", "train-00043", "train-00056"]
SPLIT_FILES = {"dev": "dev", "test": "test"}
SAMPLE_RATE = 16000
MIN_DUR, MAX_DUR = 1.0, 17.0  # Sekunden
MIN_CPS, MAX_CPS = 3.0, 30.0  # Zeichen (normalisierter Text) pro Sekunde
ALLOWED_RAW = set("abcdefghijklmnopqrstuvwxyzäöüß -")  # alles andere (z. B. Apostroph) -> Äußerung verwerfen
N_EVAL = 1000
SEED = 0
N_MELS = 80
COLUMNS = ["id", "transcript", "speaker_id", "audio_duration"]

_LOG_PATH: Path | None = None


def log(msg: str) -> None:
    line = f"{datetime.now():%H:%M:%S} {msg}"
    print(line, flush=True)
    if _LOG_PATH is not None:
        with open(_LOG_PATH, "a", encoding="utf-8") as f:
            f.write(line + "\n")


# ---------------------------------------------------------------- Filter ----


def check_utterance(raw: str, dur: float, normalize) -> tuple[str | None, str]:
    """Liefert (normalisierter Text, "") bei Erfolg, sonst (None, Ablehnungsgrund)."""
    if dur < MIN_DUR:
        return None, "too_short"
    if dur > MAX_DUR:
        return None, "too_long"
    if not raw or not raw.strip():
        return None, "empty_text"
    if any(ch not in ALLOWED_RAW for ch in raw.lower()):
        return None, "bad_chars"
    text = normalize(raw)
    if not text:
        return None, "empty_text"
    cps = len(text) / dur
    if cps < MIN_CPS:
        return None, "cps_low"
    if cps > MAX_CPS:
        return None, "cps_high"
    return text, ""


def normalizer_fingerprint() -> str:
    """Hash der Normalisierungs-Module (zum Erkennen von Änderungen während des Laufs)."""
    import stimme.text.stt_norm as m

    h = hashlib.sha1(Path(m.__file__).read_bytes())
    p = Path(m.__file__).with_name("normalize.py")
    if p.exists():
        h.update(p.read_bytes())
    return h.hexdigest()[:12]


# ------------------------------------------------------------ Einheiten ----


def read_table_meta(path: Path) -> dict:
    """Spalten ohne Audio (schnell) + Row-Group-Grenzen."""
    import pyarrow.parquet as pq

    pf = pq.ParquetFile(path)
    cols = pf.read(columns=COLUMNS).to_pydict()
    rg_rows = [pf.metadata.row_group(i).num_rows for i in range(pf.metadata.num_row_groups)]
    return {"cols": cols, "rg_rows": rg_rows}


def select_eval_ids(path: Path, n: int, seed: int, normalize) -> tuple[list[str], dict]:
    """Zufällige, gefilterte Auswahl (fester Seed) für Dev/Test. Gibt (ids, Ablehnungsstatistik) zurück."""
    cols = read_table_meta(path)["cols"]
    cand: list[str] = []
    rejected: dict[str, int] = {}
    for i, raw, d in zip(cols["id"], cols["transcript"], cols["audio_duration"]):
        text, why = check_utterance(raw, float(d), normalize)
        if text is None:
            rejected[why] = rejected.get(why, 0) + 1
        else:
            cand.append(i)
    rng = np.random.default_rng(seed)
    if len(cand) > n:
        pick = np.sort(rng.choice(len(cand), size=n, replace=False))
        chosen = [cand[j] for j in pick]
    else:
        chosen = cand
    rejected["not_sampled"] = len(cand) - len(chosen)
    return chosen, rejected


def make_units(
    raw_dir: Path, parts_dir: Path, train_shards, eval_ids: dict[str, list[str]], rg_per_unit: int, max_units_per_file: int | None = None
) -> list[dict]:
    import pyarrow.parquet as pq

    files = [(s, "train", s) for s in train_shards] + [(n, n, n) for n in SPLIT_FILES]
    units = []
    for stem, split, shard in files:
        path = raw_dir / f"{stem}.parquet"
        n_rg = pq.ParquetFile(path).metadata.num_row_groups
        select = set(eval_ids[split]) if split in eval_ids else None
        for c, a in enumerate(range(0, n_rg, rg_per_unit)):
            if max_units_per_file is not None and c >= max_units_per_file:
                break
            name = f"{split}__{shard}__{c:03d}"
            units.append(
                {
                    "name": name,
                    "split": split,
                    "path": str(path),
                    "rg": [a, min(a + rg_per_unit, n_rg)],
                    "select": sorted(select) if select is not None else None,
                    "parts": str(parts_dir),
                }
            )
    return units


def _decode(blob: bytes) -> np.ndarray:
    import soundfile as sf

    wav, sr = sf.read(io.BytesIO(blob), dtype="float32", always_2d=True)
    wav = wav.mean(axis=1) if wav.shape[1] > 1 else wav[:, 0]
    if sr != SAMPLE_RATE:
        from scipy.signal import resample_poly

        g = math.gcd(SAMPLE_RATE, int(sr))
        wav = resample_poly(wav, SAMPLE_RATE // g, int(sr) // g).astype(np.float32)
    return np.ascontiguousarray(wav, dtype=np.float32)


def _init_worker() -> None:
    import torch

    torch.set_num_threads(1)


def process_unit(unit: dict) -> dict:
    """Verarbeitet eine Einheit; schreibt <name>.u8, <name>.jsonl und zuletzt <name>.json (Fertig-Marker)."""
    import pyarrow.parquet as pq
    import torch

    from stimme.audio.stt_features import Q_MIN, Q_STEP, quantize_fbank, stt_fbank
    from stimme.text.stt_norm import normalize_transcript

    torch.set_num_threads(1)
    t0 = time.time()
    parts = Path(unit["parts"])
    base = parts / unit["name"]
    select = set(unit["select"]) if unit["select"] is not None else None
    pf = pq.ParquetFile(unit["path"])
    rejected: dict[str, int] = {}
    sum_q = np.zeros(N_MELS, dtype=np.int64)
    sumsq_q = np.zeros(N_MELS, dtype=np.int64)
    n_utts = n_frames = n_samples = n_rows = n_mismatch = 0
    speakers: set[str] = set()
    t_decode = t_feat = 0.0
    tmp_u8 = Path(str(base) + ".u8.tmp")
    lines = []
    with open(tmp_u8, "wb") as fu8:
        for rg in range(unit["rg"][0], unit["rg"][1]):
            tab = pf.read_row_group(rg, columns=COLUMNS + ["audio"]).to_pydict()
            for i in range(len(tab["id"])):
                n_rows += 1
                uid, raw, spk, dur = tab["id"][i], tab["transcript"][i], str(tab["speaker_id"][i]), float(tab["audio_duration"][i])
                if select is not None and uid not in select:
                    continue
                text, why = check_utterance(raw, dur, normalize_transcript)
                if text is None:
                    rejected[why] = rejected.get(why, 0) + 1
                    continue
                t1 = time.time()
                try:
                    wav = _decode(tab["audio"][i]["bytes"])
                except Exception as e:  # defektes Audio: überspringen, aber zählen
                    rejected["decode_error"] = rejected.get("decode_error", 0) + 1
                    log(f"WARN Dekodierfehler {uid}: {e}")
                    continue
                t_decode += time.time() - t1
                real_dur = len(wav) / SAMPLE_RATE
                if not (MIN_DUR <= real_dur <= MAX_DUR) or not np.isfinite(wav).all():
                    rejected["bad_audio"] = rejected.get("bad_audio", 0) + 1
                    continue
                if abs(real_dur - dur) > 0.25:
                    n_mismatch += 1
                t1 = time.time()
                q = quantize_fbank(stt_fbank(wav))
                t_feat += time.time() - t1
                fu8.write(q.tobytes())
                qi = q.astype(np.int64)
                sum_q += qi.sum(0)
                sumsq_q += (qi * qi).sum(0)
                lines.append({"id": uid, "raw": raw, "text": text, "speaker": spk, "n_frames": int(q.shape[0]), "offset": n_frames})
                n_frames += q.shape[0]
                n_samples += len(wav)
                n_utts += 1
                speakers.add(spk)
    with open(str(base) + ".jsonl.tmp", "w", encoding="utf-8") as f:
        for r in lines:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    os.replace(tmp_u8, str(base) + ".u8")
    os.replace(str(base) + ".jsonl.tmp", str(base) + ".jsonl")
    stats = {
        "name": unit["name"],
        "split": unit["split"],
        "rows_seen": n_rows,
        "n_utts": n_utts,
        "n_frames": n_frames,
        "n_samples": n_samples,
        "speakers": sorted(speakers),
        "rejected": rejected,
        "dur_mismatch": n_mismatch,
        "sum_q": sum_q.tolist(),
        "sumsq_q": sumsq_q.tolist(),
        "q_min": Q_MIN,
        "q_step": Q_STEP,
        "seconds_wall": round(time.time() - t0, 2),
        "seconds_decode": round(t_decode, 2),
        "seconds_feat": round(t_feat, 2),
        "normalizer": normalizer_fingerprint(),
    }
    tmp = Path(str(base) + ".json.tmp")
    tmp.write_text(json.dumps(stats), encoding="utf-8")
    os.replace(tmp, str(base) + ".json")  # Fertig-Marker zuletzt
    return stats


# ------------------------------------------------------------------ Merge ----


def merge(units: list[dict], out_dir: Path, parts_dir: Path, speaker_info: dict, extra_meta: dict, keep_parts: bool) -> dict:
    """Fügt alle Teile zusammen: fbank.u8, {train,dev,test}.jsonl, meta.json. Text wird dabei einheitlich neu normalisiert."""
    from stimme.audio.stt_features import Q_MIN, Q_STEP, quant_meta
    from stimme.text.stt_norm import normalize_transcript

    fp_now = normalizer_fingerprint()
    all_stats = {u["name"]: json.loads((parts_dir / f"{u['name']}.json").read_text(encoding="utf-8")) for u in units}
    fps = sorted({s["normalizer"] for s in all_stats.values()})
    if len(fps) > 1 or fps[0] != fp_now:
        log(f"HINWEIS: Normalisierer hat sich geändert ({fps} -> {fp_now}); Texte werden beim Merge einheitlich neu berechnet.")

    tmp_fbank = out_dir / "fbank.u8.tmp"
    frame_off = 0
    split_info: dict[str, dict] = {}
    q_sum = np.zeros(N_MELS, dtype=np.int64)
    q_sumsq = np.zeros(N_MELS, dtype=np.int64)
    rejected_merge: dict[str, int] = {}
    with open(tmp_fbank, "wb") as fout:
        for split in ("train", "dev", "test"):
            su = [u for u in units if u["split"] == split]
            jl = open(out_dir / f"{split}.jsonl.tmp", "w", encoding="utf-8")
            info = {"utterances": 0, "frames": 0, "speakers": set(), "chars": 0, "rejected": {}, "dur_mismatch": 0}
            for u in su:
                st = all_stats[u["name"]]
                info["dur_mismatch"] += st.get("dur_mismatch", 0)
                for k, v in st["rejected"].items():
                    info["rejected"][k] = info["rejected"].get(k, 0) + v
                if st["n_utts"] == 0:
                    continue
                rows = [json.loads(l) for l in open(parts_dir / f"{u['name']}.jsonl", encoding="utf-8")]
                mm = np.memmap(parts_dir / f"{u['name']}.u8", dtype=np.uint8, mode="r").reshape(-1, N_MELS)
                for r in rows:
                    text = normalize_transcript(r["raw"])
                    dur = (r["n_frames"] - 1) / 100.0
                    cps = len(text) / max(dur, 1e-6)
                    if not text or not (MIN_CPS <= cps <= MAX_CPS):
                        rejected_merge[split] = rejected_merge.get(split, 0) + 1
                        continue
                    blk = np.asarray(mm[r["offset"] : r["offset"] + r["n_frames"]])
                    fout.write(blk.tobytes())
                    if split == "train":
                        bi = blk.astype(np.int64)
                        q_sum += bi.sum(0)
                        q_sumsq += (bi * bi).sum(0)
                    jl.write(json.dumps({"id": r["id"], "text": text, "speaker": r["speaker"], "n_frames": r["n_frames"], "offset": frame_off}, ensure_ascii=False) + "\n")
                    frame_off += r["n_frames"]
                    info["utterances"] += 1
                    info["frames"] += r["n_frames"]
                    info["speakers"].add(r["speaker"])
                    info["chars"] += len(text)
                del mm
            jl.close()
            os.replace(out_dir / f"{split}.jsonl.tmp", out_dir / f"{split}.jsonl")
            info["seconds_exact"] = sum(all_stats[u["name"]]["n_samples"] for u in su) / SAMPLE_RATE
            split_info[split] = info
    os.replace(tmp_fbank, out_dir / "fbank.u8")

    n_train_frames = split_info["train"]["frames"]
    qmean = q_sum / n_train_frames
    qstd = np.sqrt(np.maximum(q_sumsq / n_train_frames - qmean**2, 0.0))
    feat_mean = qmean * Q_STEP + Q_MIN
    feat_std = qstd * Q_STEP
    splits_out = {}
    for s, i in split_info.items():
        hours = i["frames"] / 100.0 / 3600.0
        splits_out[s] = {
            "utterances": i["utterances"],
            "hours": round(hours, 3),
            "speakers": len(i["speakers"]),
            "frames": i["frames"],
            "chars": i["chars"],
            "mean_dur_s": round(i["frames"] / 100.0 / max(i["utterances"], 1), 3),
            "rejected": i["rejected"],
            "dur_mismatch_gt_0.25s": i["dur_mismatch"],
        }
    spk = {s: i["speakers"] for s, i in split_info.items()}
    meta = {
        "version": 1,
        "created": datetime.now().isoformat(timespec="seconds"),
        "sr": SAMPLE_RATE,
        "n_mels": N_MELS,
        "hop": 160,
        "frame_shift_s": 0.01,
        "fbank": {"file": "fbank.u8", "dtype": "uint8", "shape": [frame_off, N_MELS], "offset_unit": "frames (Zeilen zu 80 Byte)"},
        "quant": quant_meta(),
        "feat_stats_split": "train",
        "feat_mean": [round(float(x), 5) for x in feat_mean],
        "feat_std": [round(float(x), 5) for x in feat_std],
        "filters": {"dur_s": [MIN_DUR, MAX_DUR], "chars_per_s": [MIN_CPS, MAX_CPS], "allowed_raw_chars": "a-zäöüß, Leerzeichen, Bindestrich", "n_eval": N_EVAL, "seed": SEED},
        "splits": splits_out,
        "rejected_at_merge": rejected_merge,
        "speaker_overlap": {
            "train_dev": len(spk["train"] & spk["dev"]),
            "train_test": len(spk["train"] & spk["test"]),
            "dev_test": len(spk["dev"] & spk["test"]),
            **speaker_info,
        },
        "normalizer": fp_now,
        **extra_meta,
    }
    (out_dir / "meta.json.tmp").write_text(json.dumps(meta, indent=1, ensure_ascii=False), encoding="utf-8")
    os.replace(out_dir / "meta.json.tmp", out_dir / "meta.json")
    if not keep_parts:
        shutil.rmtree(parts_dir, ignore_errors=True)
    return meta


# --------------------------------------------------------------- Treiber ----


def all_speakers(raw_dir: Path, names: list[str]) -> set[str]:
    import pyarrow.parquet as pq

    out: set[str] = set()
    for n in names:
        out |= set(pq.read_table(raw_dir / f"{n}.parquet", columns=["speaker_id"]).column(0).to_pylist())
    return {str(s) for s in out}


def prepare(
    raw_dir: Path,
    out_dir: Path,
    train_shards=TRAIN_SHARDS,
    n_eval: int = N_EVAL,
    workers: int = 2,
    rg_per_unit: int = 5,
    keep_parts: bool = False,
    force: bool = False,
    max_units_per_file: int | None = None,
) -> dict:
    global _LOG_PATH
    out_dir.mkdir(parents=True, exist_ok=True)
    _LOG_PATH = out_dir / "prepare.log"
    parts_dir = out_dir / "parts"
    parts_dir.mkdir(exist_ok=True)
    if (out_dir / "meta.json").exists() and not force:
        log("meta.json existiert bereits – nichts zu tun (--force zum Neuaufbau).")
        return json.loads((out_dir / "meta.json").read_text(encoding="utf-8"))
    from stimme.text.stt_norm import normalize_transcript

    t_start = time.time()
    log(f"Start: raw={raw_dir} out={out_dir} workers={workers} rg_per_unit={rg_per_unit} normalizer={normalizer_fingerprint()}")
    # Dev/Test-Auswahl (deterministisch)
    eval_ids: dict[str, list[str]] = {}
    eval_rej: dict[str, dict] = {}
    for split in SPLIT_FILES:
        sel_file = parts_dir / f"select_{split}.json"
        ids, rej = select_eval_ids(raw_dir / f"{split}.parquet", n_eval, SEED, normalize_transcript)
        eval_ids[split], eval_rej[split] = ids, rej
        sel_file.write_text(json.dumps(ids))
        log(f"{split}: {len(ids)} Äußerungen gewählt (Seed {SEED}); Kandidaten-Ablehnungen: {rej}")
    spk_train = all_speakers(raw_dir, list(train_shards))
    spk_dev = all_speakers(raw_dir, ["dev"])
    spk_test = all_speakers(raw_dir, ["test"])
    speaker_info = {
        "all_rows_train_speakers": len(spk_train),
        "all_rows_dev_speakers": len(spk_dev),
        "all_rows_test_speakers": len(spk_test),
        "all_rows_train_dev": len(spk_train & spk_dev),
        "all_rows_train_test": len(spk_train & spk_test),
        "all_rows_dev_test": len(spk_dev & spk_test),
    }
    log(f"Sprecher (alle Zeilen der Rohdateien): {speaker_info}")

    units = make_units(raw_dir, parts_dir, train_shards, eval_ids, rg_per_unit, max_units_per_file)
    todo = [u for u in units if not (parts_dir / f"{u['name']}.json").exists()]
    log(f"{len(units)} Einheiten, davon {len(units) - len(todo)} bereits fertig (Resume), {len(todo)} offen")

    done_audio = 0.0
    t_work = time.time()
    n_done = 0

    def report(st: dict) -> None:
        nonlocal done_audio, n_done
        n_done += 1
        done_audio += st["n_samples"] / SAMPLE_RATE
        el = time.time() - t_work
        rate = done_audio / max(el, 1e-6)
        log(
            f"[{n_done}/{len(todo)}] {st['name']}: {st['n_utts']} Äußerungen, {st['n_samples'] / SAMPLE_RATE / 3600:.2f} h, "
            f"{st['seconds_wall']:.0f}s (dec {st['seconds_decode']:.0f}s, fbank {st['seconds_feat']:.0f}s) | gesamt {done_audio / 3600:.1f} h, "
            f"{rate:.0f}x Echtzeit, vergangen {el / 60:.1f} min"
        )

    if todo:
        if workers <= 1:
            _init_worker()
            for u in todo:
                report(process_unit(u))
        else:
            ctx = mp.get_context("spawn")
            with ctx.Pool(workers, initializer=_init_worker) as pool:
                for st in pool.imap_unordered(process_unit, todo):
                    report(st)
    t_prep = time.time() - t_work
    log("Alle Einheiten fertig, starte Merge …")
    t_m = time.time()
    extra = {
        "build": {
            "workers": workers,
            "rg_per_unit": rg_per_unit,
            "seconds_processing_this_run": round(t_prep, 1),
            "audio_hours_processed_this_run": round(done_audio / 3600, 2),
            "realtime_factor_this_run": round(done_audio / max(t_prep, 1e-6), 1),
            "source_shards": list(train_shards) + ["dev", "test"],
        },
        "eval_candidates_rejected": eval_rej,
    }
    meta = merge(units, out_dir, parts_dir, speaker_info, extra, keep_parts)
    log(f"Merge fertig ({time.time() - t_m:.0f}s). Gesamtdauer dieses Laufs {(time.time() - t_start) / 60:.1f} min")
    for s, i in meta["splits"].items():
        log(f"  {s}: {i['utterances']} Äußerungen, {i['hours']:.2f} h, {i['speakers']} Sprecher")
    return meta


def refresh_text(raw_dir: Path, out_dir: Path, train_shards=TRAIN_SHARDS) -> dict[str, int]:
    """Berechnet nur die ``text``-Felder der Manifeste neu (z. B. nach Änderung von ``normalize_transcript``); Audio bleibt unberührt.

    Äußerungen, deren neuer Text leer wäre, behalten den alten Text (wird gezählt). Danach BPE neu lernen!
    """
    import pyarrow.parquet as pq

    from stimme.text.stt_norm import normalize_transcript

    global _LOG_PATH
    _LOG_PATH = out_dir / "prepare.log"
    raw_by_id: dict[str, str] = {}
    for stem in [*train_shards, *SPLIT_FILES]:
        t = pq.read_table(raw_dir / f"{stem}.parquet", columns=["id", "transcript"]).to_pydict()
        raw_by_id.update(zip(t["id"], t["transcript"]))
    stats = {"changed": 0, "kept_old_empty": 0, "total": 0}
    for split in ("train", "dev", "test"):
        path = out_dir / f"{split}.jsonl"
        rows = [json.loads(line) for line in open(path, encoding="utf-8")]
        for r in rows:
            new = normalize_transcript(raw_by_id[r["id"]])
            stats["total"] += 1
            if not new:
                stats["kept_old_empty"] += 1
            elif new != r["text"]:
                stats["changed"] += 1
                r["text"] = new
        tmp = path.with_name(path.name + ".tmp")
        tmp.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
        os.replace(tmp, path)
    meta_path = out_dir / "meta.json"
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    meta["normalizer"] = normalizer_fingerprint()
    meta["text_refreshed"] = datetime.now().isoformat(timespec="seconds")
    meta_path.write_text(json.dumps(meta, indent=1, ensure_ascii=False), encoding="utf-8")
    log(f"Texte neu normalisiert: {stats}")
    return stats


def main(argv: list[str] | None = None) -> None:
    from stimme.config import RAW, STT_DATA

    ap = argparse.ArgumentParser(description="STT-Daten aufbereiten (MLS Deutsch -> uint8-Log-Mel).")
    ap.add_argument("--raw", type=Path, default=RAW / "mls_de", help="Ordner mit den MLS-Parquet-Dateien")
    ap.add_argument("--out", type=Path, default=STT_DATA, help="Ausgabeordner ($STIMME_DATA/stt)")
    ap.add_argument("--workers", type=int, default=2, help="Prozesse (höchstens 2 laut Projektvorgabe)")
    ap.add_argument("--rg-per-unit", type=int, default=5, help="Row-Groups pro Arbeitseinheit")
    ap.add_argument("--n-eval", type=int, default=N_EVAL, help="Äußerungen für Dev und Test")
    ap.add_argument("--max-units-per-file", type=int, default=None, help="nur Rauchtest: höchstens so viele Einheiten je Parquet-Datei")
    ap.add_argument("--refresh-text", action="store_true", help="nur die Texte der Manifeste neu normalisieren (kein Audio)")
    ap.add_argument("--keep-parts", action="store_true", help="Teildateien nach dem Merge behalten")
    ap.add_argument("--force", action="store_true", help="auch bei vorhandener meta.json neu mergen/aufbauen")
    a = ap.parse_args(argv)
    if a.workers > 2:
        sys.exit("Fehler: höchstens 2 Prozesse erlaubt.")
    if a.refresh_text:
        refresh_text(a.raw, a.out)
        return
    prepare(a.raw, a.out, n_eval=a.n_eval, workers=a.workers, rg_per_unit=a.rg_per_unit, keep_parts=a.keep_parts, force=a.force, max_units_per_file=a.max_units_per_file)


if __name__ == "__main__":
    main()
