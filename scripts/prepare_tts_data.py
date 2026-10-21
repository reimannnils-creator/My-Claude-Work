#!/usr/bin/env python
"""Bereitet den TTS-Datensatz (Thorsten TV-2022.10-Neutral) für Aligner, Akustikmodell und Vokoder auf.

Eingabe : $STIMME_DATA/raw/thorsten/*.parquet (44,1 kHz WAV-Bytes + Text + Metadaten)
Ausgabe : $STIMME_DATA/tts/  (Formate: docs/ARCHITEKTUR.md §6, Details: docs/DATEN_TTS.md)
Englisch: ``--lang en --source ljspeech`` liest $STIMME_DATA/raw/ljspeech (HF ``MikhailT/lj-speech``, Spalte ``normalized_text``)
und schreibt nach $STIMME_DATA/tts_en (siehe docs/TTS_ENGLISH.md); der deutsche Pfad bleibt unverändert.
    wav22k.i16     int16-Memmap, alle Äußerungen konkateniert (22,05 kHz)
    mel.f16        float16 [Σ n_frames, 80]  ln(Betrags-Mel), exakt ``tts_mel`` auf dem int16-Signal
    f0.f16         float16 [Σ n_frames]      F0 in Hz, 0 = stimmlos (eigener Tracker, stimme.audio.f0)
    energy.f16     float16 [Σ n_frames]      L2-Norm des linearen Betragsspektrums je Frame
    manifest.jsonl eine Zeile je Äußerung (id, text, split, n_samples, wav_offset, n_frames, mel_offset, ...)
    meta.json      Statistiken (Mel-Mean/Std, F0/Energie nur stimmhaft, Stunden, Zeichen, Splits, Verworfenes)
    rejected.jsonl verworfene Äußerungen mit Grund

Stufen (``--stage``): ``shards`` (Dekodieren/Resampling/Mel/Energie je Shard, resume-fähig), ``f0`` (F0 je Shard,
resume-fähig), ``merge`` (Zusammenführen, Splits, Statistik), ``verify`` (Konsistenzprüfung), ``all`` = shards+f0+merge+verify.
Zwischenergebnisse je Shard liegen in ``<out>/_work/shard_XX/``; ein vorhandenes ``done.json`` bedeutet "fertig"
(``_work/`` darf nach erfolgreichem Merge gelöscht werden, spart ~2,4 GB; ein Neuaufbau rechnet dann alles neu).

Aufruf (lange Läufe über scripts/run_bg.sh, höchstens 2 Prozesse, niedrige Priorität):
    scripts/run_bg.sh prep_tts 2 nice -n 10 /home/user/.venv-stimme/bin/python scripts/prepare_tts_data.py --stage all
"""
from __future__ import annotations

# Jeder Prozess rechnet single-threaded (Parallelität nur über Shards); vor dem numpy-Import setzen.
import os

for _v in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "NUMEXPR_NUM_THREADS"):
    os.environ[_v] = "1"

import argparse
import hashlib
import json
import multiprocessing as mp
import shutil
import sys
import time
import unicodedata
from collections import Counter
from pathlib import Path

import numpy as np

from stimme.config import DATA, RAW, TTS, TTS_DATA

SR = TTS.sr
N_MELS = TTS.n_mels
HOP = TTS.hop
VERSION = 1  # bei Änderung der Verarbeitung erhöhen -> Shard-Caches werden ungültig
MAX_WORKERS = 4
GOOD_MIC = "good_rodePodcaster"

# Quellen: Parquet-Spalten und Feldzuordnung. "thorsten" = deutscher Standardpfad (unverändert).
SOURCES: dict[str, dict] = {
    "thorsten": dict(raw="thorsten", out="tts", cols=["audio", "id", "text", "microphone"],
                     uid=lambda r: r["id"], text=lambda r: r["text"] or "", mic=lambda r: r.get("microphone") or ""),
    # LJSpeech (HF MikhailT/lj-speech, Public Domain): normalized_text = Zahlen/Abkürzungen schon ausgeschrieben
    "ljspeech": dict(raw="ljspeech", out="tts_en", cols=["audio", "file", "normalized_text"],
                     uid=lambda r: str(r["file"]).rsplit(".", 1)[0], text=lambda r: r["normalized_text"] or "",
                     mic=lambda r: ""),
}

DEFAULTS = dict(
    min_dur=0.8,  # s: kürzere Äußerungen sind für Aligner/Akustikmodell wertlos
    max_dur=20.0,  # s
    min_cps=5.0,  # Zeichen/s: darunter stimmen Text und Audio sehr wahrscheinlich nicht überein
    max_cps=28.0,  # Zeichen/s
    min_peak=0.01,  # Spitze < -40 dBFS: praktisch stumm
    max_clip_frac=0.002,  # Anteil an Samples mit |x| >= 32767
    n_val=120,
    n_test=120,
)


# --------------------------------------------------------------------------------------------------
# Hilfen
# --------------------------------------------------------------------------------------------------
def _atomic_write_text(path: Path, text: str) -> None:
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


def _params_key(p: dict) -> str:
    keys = ("min_dur", "max_dur", "min_cps", "max_cps", "min_peak", "max_clip_frac")
    extra = {"source": p["source"]} if p.get("source", "thorsten") != "thorsten" else {}  # Schlüssel der deutschen Caches bleibt gleich
    return json.dumps({"v": VERSION, **{k: p[k] for k in keys}, **extra}, sort_keys=True)


def shard_paths(raw: Path) -> list[Path]:
    paths = sorted(raw.glob("*.parquet"))
    if not paths:
        raise SystemExit(f"Keine Parquet-Dateien in {raw}")
    return paths


def clean_text(text: str) -> str:
    """NFC-Normalisierung (kombinierende Trema -> ä/ö/ü), Whitespace zusammenfassen. Groß-/Kleinschreibung bleibt."""
    return " ".join(unicodedata.normalize("NFC", text).split())


def _worker_init() -> None:
    try:
        os.nice(10)
    except OSError:
        pass
    import torch

    torch.set_num_threads(1)


def _log(msg: str) -> None:
    print(time.strftime("%H:%M:%S"), msg, flush=True)


# --------------------------------------------------------------------------------------------------
# Stufe 1: Shards dekodieren
# --------------------------------------------------------------------------------------------------
def process_shard(job: tuple[int, str, str, dict, int | None]) -> dict:
    idx, parquet_path, work_dir, p, limit = job
    import pyarrow.parquet as pq
    import torch

    from stimme.audio.features import tts_mel_energy
    from stimme.audio.io import float_to_pcm16, load_audio, resample

    torch.set_num_threads(1)
    work = Path(work_dir)
    final = work / f"shard_{idx:02d}"
    key = _params_key(p) + f"|limit={limit}"
    if (final / "done.json").exists():
        done = json.loads((final / "done.json").read_text())
        if done.get("key") == key:
            _log(f"[shard {idx:02d}] bereits fertig ({done['n_kept']} Äußerungen) -> übersprungen")
            return done
        shutil.rmtree(final)
    tmp = work / f"shard_{idx:02d}.tmp"
    if tmp.exists():
        shutil.rmtree(tmp)
    tmp.mkdir(parents=True)

    pf = pq.ParquetFile(parquet_path)
    total_rows = pf.metadata.num_rows if limit is None else min(limit, pf.metadata.num_rows)
    src = SOURCES[p.get("source", "thorsten")]
    cols = src["cols"]
    t0 = time.time()
    n_seen = n_samples_total = n_frames_total = 0
    audio_sec = 0.0
    kept: list[dict] = []
    rejected: list[dict] = []
    with open(tmp / "wav.i16", "wb") as f_wav, open(tmp / "mel.f16", "wb") as f_mel, open(tmp / "energy.f16", "wb") as f_en:
        for batch in pf.iter_batches(batch_size=32, columns=cols):
            for row in batch.to_pylist():
                if limit is not None and n_seen >= limit:
                    break
                n_seen += 1
                if n_seen % 100 == 0:
                    el = time.time() - t0
                    _log(
                        f"[shard {idx:02d}] {n_seen}/{total_rows} ({100 * n_seen / total_rows:.0f} %), "
                        f"{audio_sec / 3600:.2f} h Audio, {audio_sec / max(el, 1e-6):.0f}x Echtzeit, "
                        f"Rest ~{el / n_seen * (total_rows - n_seen) / 60:.1f} min"
                    )
                uid, mic = src["uid"](row), src["mic"](row)
                text = clean_text(src["text"](row))

                def reject(reason: str, **extra) -> None:
                    rejected.append({"id": uid, "reason": reason, "text": text, "microphone": mic, **extra})

                if not text:
                    reject("empty_text")
                    continue
                try:
                    wav, sr0 = load_audio(row["audio"]["bytes"])
                except Exception as exc:  # defektes Audio
                    reject("decode_error", error=str(exc)[:120])
                    continue
                if wav.size == 0:
                    reject("empty_audio")
                    continue
                wav = resample(wav, sr0, SR)
                pcm = float_to_pcm16(wav)
                n = int(pcm.size)
                dur = n / SR
                cps = len(text) / dur
                peak = float(np.abs(pcm.astype(np.int32)).max()) / 32768.0
                clip_frac = float(np.mean(np.abs(pcm.astype(np.int32)) >= 32767))
                if dur < p["min_dur"]:
                    reject("too_short", duration=round(dur, 3))
                    continue
                if dur > p["max_dur"]:
                    reject("too_long", duration=round(dur, 3))
                    continue
                if cps < p["min_cps"]:
                    reject("cps_too_low", duration=round(dur, 3), cps=round(cps, 2))
                    continue
                if cps > p["max_cps"]:
                    reject("cps_too_high", duration=round(dur, 3), cps=round(cps, 2))
                    continue
                if peak < p["min_peak"]:
                    reject("too_quiet", peak=round(peak, 5))
                    continue
                if clip_frac > p["max_clip_frac"]:
                    reject("clipping", clip_frac=round(clip_frac, 5))
                    continue
                mel, energy = tts_mel_energy(pcm)
                n_fr = int(mel.shape[0])
                assert n_fr == n // HOP + 1
                rms = float(np.sqrt(np.mean((pcm.astype(np.float64) / 32768.0) ** 2)))
                kept.append(
                    {
                        "id": uid,
                        "text": text,
                        "n_samples": n,
                        "wav_offset": n_samples_total,
                        "n_frames": n_fr,
                        "mel_offset": n_frames_total,
                        "duration": round(dur, 4),
                        "microphone": mic,
                        "peak": round(peak, 5),
                        "rms_db": round(20.0 * np.log10(max(rms, 1e-9)), 2),
                        "clipped": int(round(clip_frac * n)),
                    }
                )
                f_wav.write(pcm.tobytes())
                f_mel.write(mel.numpy().astype(np.float16).tobytes())
                f_en.write(energy.numpy().astype(np.float16).tobytes())
                n_samples_total += n
                n_frames_total += n_fr
                audio_sec += dur
            if limit is not None and n_seen >= limit:
                break
    with open(tmp / "manifest.jsonl", "w", encoding="utf-8") as f:
        for e in kept:
            f.write(json.dumps(e, ensure_ascii=False) + "\n")
    with open(tmp / "rejected.jsonl", "w", encoding="utf-8") as f:
        for e in rejected:
            f.write(json.dumps(e, ensure_ascii=False) + "\n")
    done = {
        "key": key,
        "shard": idx,
        "source": Path(parquet_path).name,
        "n_seen": n_seen,
        "n_kept": len(kept),
        "n_rejected": len(rejected),
        "n_samples": n_samples_total,
        "n_frames": n_frames_total,
        "seconds": round(time.time() - t0, 1),
    }
    (tmp / "done.json").write_text(json.dumps(done))
    os.replace(tmp, final)
    _log(f"[shard {idx:02d}] fertig: {len(kept)} behalten, {len(rejected)} verworfen, {done['seconds']} s")
    return done


# --------------------------------------------------------------------------------------------------
# Stufe 2: F0 je Shard
# --------------------------------------------------------------------------------------------------
def f0_shard(job: tuple[int, str]) -> dict:
    idx, work_dir = job
    from stimme.audio.f0 import F0_VERSION, extract_f0

    shard = Path(work_dir) / f"shard_{idx:02d}"
    out = shard / "f0.f16"
    state = shard / "f0_done.json"
    if state.exists() and out.exists() and json.loads(state.read_text()).get("f0_version") == F0_VERSION:
        _log(f"[f0 {idx:02d}] bereits fertig -> übersprungen")
        return json.loads(state.read_text())
    entries = [json.loads(line) for line in (shard / "manifest.jsonl").read_text(encoding="utf-8").splitlines()]
    wav = np.memmap(shard / "wav.i16", dtype=np.int16, mode="r")
    t0 = time.time()
    audio_sec = 0.0
    n_voiced = n_frames = 0
    tmp = out.with_name("f0.f16.tmp")
    with open(tmp, "wb") as f:
        for i, e in enumerate(entries):
            x = wav[e["wav_offset"] : e["wav_offset"] + e["n_samples"]].astype(np.float32) / 32768.0
            f0 = extract_f0(x, SR, HOP)
            assert f0.shape[0] == e["n_frames"], (e["id"], f0.shape, e["n_frames"])
            f.write(f0.astype(np.float16).tobytes())
            n_voiced += int((f0 > 0).sum())
            n_frames += f0.shape[0]
            audio_sec += e["n_samples"] / SR
            if (i + 1) % 200 == 0 or i + 1 == len(entries):
                el = time.time() - t0
                _log(f"[f0 {idx:02d}] {i + 1}/{len(entries)}, {audio_sec / max(el, 1e-6):.0f}x Echtzeit")
    state.unlink(missing_ok=True)  # erst ungültig markieren, dann Datei tauschen, dann Zustand schreiben
    os.replace(tmp, out)
    done = {"shard": idx, "f0_version": F0_VERSION, "n_frames": n_frames, "n_voiced": n_voiced, "seconds": round(time.time() - t0, 1)}
    state.write_text(json.dumps(done))
    return done


# --------------------------------------------------------------------------------------------------
# Stufe 3: Zusammenführen + Statistik
# --------------------------------------------------------------------------------------------------
def _concat(parts: list[Path], dst: Path) -> None:
    tmp = dst.with_name(dst.name + ".tmp")
    with open(tmp, "wb") as out:
        for p in parts:
            with open(p, "rb") as f:
                shutil.copyfileobj(f, out, 16 << 20)
    os.replace(tmp, dst)


def _percentiles(x: np.ndarray, qs=(1, 5, 25, 50, 75, 95, 99)) -> dict:
    if x.size == 0:
        return {}
    return {f"p{q}": float(np.percentile(x, q)) for q in qs}


def _split_ids(entries: list[dict], n_val: int, n_test: int) -> dict[str, str]:
    """Deterministisch nach SHA-1 des IDs: erst val, dann test, Rest train; val/test nur vom guten Mikrofon."""
    good = [e for e in entries if e["microphone"] == GOOD_MIC]
    eligible = good if good else list(entries)  # (Mini-Datensätze in Tests haben evtl. kein Mikrofon-Feld)
    eligible.sort(key=lambda e: hashlib.sha1(e["id"].encode()).hexdigest())
    split = {e["id"]: "train" for e in entries}
    for e in eligible[:n_val]:
        split[e["id"]] = "val"
    for e in eligible[n_val : n_val + n_test]:
        split[e["id"]] = "test"
    return split


def merge(out: Path, work: Path, raw: Path, p: dict, exclude_mics: set[str]) -> dict:
    t0 = time.time()
    n_shards = len(shard_paths(raw))
    shards = [work / f"shard_{i:02d}" for i in range(n_shards)]
    missing = [s.name for s in shards if not (s / "done.json").exists()]
    if missing:
        raise SystemExit(f"Shards fehlen (erst --stage shards laufen lassen): {missing}")
    entries: list[dict] = []
    rejected: list[dict] = []
    w_off = f_off = 0
    for s in shards:
        for line in (s / "manifest.jsonl").read_text(encoding="utf-8").splitlines():
            e = json.loads(line)
            e["wav_offset"] += w_off
            e["mel_offset"] += f_off
            entries.append(e)
        for line in (s / "rejected.jsonl").read_text(encoding="utf-8").splitlines():
            rejected.append(json.loads(line))
        d = json.loads((s / "done.json").read_text())
        w_off += d["n_samples"]
        f_off += d["n_frames"]
    total_samples, total_frames = w_off, f_off
    ids = [e["id"] for e in entries]
    assert len(set(ids)) == len(ids), "doppelte IDs"
    # Optional ausgeschlossene Mikrofone bleiben in den Memmaps (Offsets je Shard fix), bekommen aber split="excluded".
    split = _split_ids([e for e in entries if e["microphone"] not in exclude_mics], p["n_val"], p["n_test"])
    for e in entries:
        e["split"] = split.get(e["id"], "excluded")

    out.mkdir(parents=True, exist_ok=True)
    fingerprint = hashlib.sha1(
        json.dumps([json.loads((s / "done.json").read_text()) for s in shards], sort_keys=True).encode()
    ).hexdigest()
    state_path = work / "merge_state.json"
    state = json.loads(state_path.read_text()) if state_path.exists() else {}
    base_ok = (
        state.get("fingerprint") == fingerprint
        and (out / "wav22k.i16").exists()
        and (out / "wav22k.i16").stat().st_size == total_samples * 2
        and (out / "mel.f16").exists()
        and (out / "mel.f16").stat().st_size == total_frames * N_MELS * 2
        and (out / "energy.f16").exists()
        and (out / "energy.f16").stat().st_size == total_frames * 2
    )
    if not base_ok:
        _log("merge: wav22k.i16 / mel.f16 / energy.f16 zusammenführen ...")
        _concat([s / "wav.i16" for s in shards], out / "wav22k.i16")
        _concat([s / "mel.f16" for s in shards], out / "mel.f16")
        _concat([s / "energy.f16" for s in shards], out / "energy.f16")
    # F0 nur, wenn alle Shards fertig sind und dieselbe Tracker-Version haben
    f0_states = [s / "f0_done.json" for s in shards]
    have_f0 = all(p_.exists() for p_ in f0_states) and all((s / "f0.f16").exists() for s in shards)
    f0_fp = None
    if have_f0:
        f0_docs = [json.loads(p_.read_text()) for p_ in f0_states]
        if len({d["f0_version"] for d in f0_docs}) != 1:
            _log("WARNUNG: Shards mit verschiedenen F0-Versionen -> F0 wird nicht zusammengeführt (erst --stage f0)")
            have_f0 = False
        else:
            f0_fp = hashlib.sha1(json.dumps(f0_docs, sort_keys=True).encode()).hexdigest()
    f0_ok = (
        have_f0
        and state.get("f0_fingerprint") == f0_fp
        and (out / "f0.f16").exists()
        and (out / "f0.f16").stat().st_size == total_frames * 2
    )
    if have_f0 and not f0_ok:
        _log("merge: f0.f16 zusammenführen ...")
        _concat([s / "f0.f16" for s in shards], out / "f0.f16")
    if not have_f0 and (out / "f0.f16").exists():
        _log("WARNUNG: f0.f16 im Ausgabeverzeichnis ist nicht aktuell (F0-Stufe unvollständig) -> meta.json: complete=false")
    state_path.write_text(json.dumps({"fingerprint": fingerprint, "f0_fingerprint": f0_fp}))
    manifest_txt = "".join(json.dumps(e, ensure_ascii=False) + "\n" for e in entries)
    _atomic_write_text(out / "manifest.jsonl", manifest_txt)
    _atomic_write_text(out / "rejected.jsonl", "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rejected))

    # ---- Statistik ----
    mel = np.memmap(out / "mel.f16", dtype=np.float16, mode="r", shape=(total_frames, N_MELS))
    energy = np.memmap(out / "energy.f16", dtype=np.float16, mode="r", shape=(total_frames,))
    f0 = np.memmap(out / "f0.f16", dtype=np.float16, mode="r", shape=(total_frames,)) if have_f0 else None
    frame_split = np.zeros(total_frames, dtype=np.int8)  # 0 = excluded, 1 = train, 2 = val, 3 = test
    code = {"excluded": 0, "train": 1, "val": 2, "test": 3}
    for e in entries:
        frame_split[e["mel_offset"] : e["mel_offset"] + e["n_frames"]] = code[e["split"]]
    s1 = np.zeros(N_MELS)
    s2 = np.zeros(N_MELS)
    n_train = 0
    f0_v, en_v = [], []
    blk = 200_000
    for a in range(0, total_frames, blk):
        b = min(a + blk, total_frames)
        tr = frame_split[a:b] == 1
        if tr.any():
            x = np.asarray(mel[a:b], dtype=np.float64)[tr]
            s1 += x.sum(0)
            s2 += (x * x).sum(0)
            n_train += x.shape[0]
            if f0 is not None:
                fv = np.asarray(f0[a:b], dtype=np.float32)[tr]
                ev = np.asarray(energy[a:b], dtype=np.float32)[tr]
                voiced = fv > 0
                f0_v.append(fv[voiced])
                en_v.append(ev[voiced])
    mel_mean = s1 / max(n_train, 1)
    mel_std = np.sqrt(np.maximum(s2 / max(n_train, 1) - mel_mean**2, 0.0))

    def split_stats(name: str) -> dict:
        es = [e for e in entries if e["split"] == name]
        return {
            "n_utterances": len(es),
            "hours": round(sum(e["n_samples"] for e in es) / SR / 3600, 4),
            "n_frames": int(sum(e["n_frames"] for e in es)),
        }

    chars = Counter()
    for e in entries:
        chars.update(e["text"])
    durs = np.array([e["duration"] for e in entries])
    peaks = np.array([e["peak"] for e in entries])
    rms = np.array([e["rms_db"] for e in entries])
    cps = np.array([len(e["text"]) / e["duration"] for e in entries])
    meta: dict = {
        "format_version": VERSION,
        "complete": bool(have_f0),
        "sr": SR,
        "n_fft": TTS.n_fft,
        "hop": HOP,
        "n_mels": N_MELS,
        "n_utterances": len(entries),
        "hours": round(total_samples / SR / 3600, 4),
        "n_samples": total_samples,
        "n_frames": total_frames,
        "splits": {k: split_stats(k) for k in ("train", "val", "test")},
        "mel_stats_over": "train-Frames (alle Frames inkl. Stille)",
        "mel_mean": [float(x) for x in mel_mean],
        "mel_std": [float(x) for x in mel_std],
        "mel_mean_global": float(mel_mean.mean()),
        "mel_std_global": float(np.sqrt((mel_std**2).mean() + mel_mean.var())),
        "log_floor": TTS.log_floor,
        "duration_s": {"min": float(durs.min()), "mean": float(durs.mean()), "max": float(durs.max()), **_percentiles(durs)},
        "chars_per_second": {"min": float(cps.min()), "mean": float(cps.mean()), "max": float(cps.max()), **_percentiles(cps)},
        "loudness_rms_dbfs": {"mean": float(rms.mean()), **_percentiles(rms)},
        "peak": {"mean": float(peaks.mean()), "max": float(peaks.max()), **_percentiles(peaks), "n_with_clipped_samples": int(sum(1 for e in entries if e["clipped"] > 0))},
        "charset": "".join(sorted(chars)),
        "n_chars": int(sum(chars.values())),
        "n_distinct_chars": len(chars),
        "microphones": {m: {"n": sum(1 for e in entries if e["microphone"] == m), "hours": round(sum(e["n_samples"] for e in entries if e["microphone"] == m) / SR / 3600, 3)} for m in sorted({e["microphone"] for e in entries})},
        "rejected": dict(Counter(r["reason"] for r in rejected)),
        "n_rejected": len(rejected),
        "filters": {k: p[k] for k in ("min_dur", "max_dur", "min_cps", "max_cps", "min_peak", "max_clip_frac")},
        "excluded_microphones": sorted(exclude_mics),
        "source": p.get("source", "thorsten"),
        "split_rule": "sha1(id) aufsteigend über Äußerungen vom Mikrofon good_rodePodcaster (ohne Mikrofonfeld: alle): erste n_val -> val, nächste n_test -> test, Rest train",
        "f0": None,
        "energy": None,
    }
    if f0 is not None and f0_v:
        fv = np.concatenate(f0_v)
        ev = np.concatenate(en_v)
        lf = np.log(fv)
        voiced_all = 0
        for a in range(0, total_frames, blk):
            voiced_all += int((np.asarray(f0[a : min(a + blk, total_frames)]) > 0).sum())
        meta["f0"] = {
            "stats_over": "stimmhafte train-Frames",
            "mean": float(fv.mean()),
            "std": float(fv.std()),
            "min": float(fv.min()),
            "max": float(fv.max()),
            "log_mean": float(lf.mean()),
            "log_std": float(lf.std()),
            **_percentiles(fv),
            "voiced_ratio_train": float(fv.size / max(n_train, 1)),
            "voiced_ratio_all": voiced_all / total_frames,
        }
        meta["energy"] = {
            "stats_over": "stimmhafte train-Frames",
            "mean": float(ev.mean()),
            "std": float(ev.std()),
            "min": float(ev.min()),
            "max": float(ev.max()),
            "log_mean": float(np.log(np.maximum(ev, 1e-5)).mean()),
            "log_std": float(np.log(np.maximum(ev, 1e-5)).std()),
            **_percentiles(ev),
        }
    # Energie-Statistik auch ohne F0 (über alle train-Frames), damit die Datei nie leer ist
    meta["energy_all_train_frames"] = {"mean": None, "std": None}
    en_sum = en_sq = 0.0
    for a in range(0, total_frames, blk):
        tr = frame_split[a : min(a + blk, total_frames)] == 1
        v = np.asarray(energy[a : min(a + blk, total_frames)], dtype=np.float64)[tr]
        en_sum += v.sum()
        en_sq += (v * v).sum()
    m_en = en_sum / max(n_train, 1)
    meta["energy_all_train_frames"] = {"mean": float(m_en), "std": float(np.sqrt(max(en_sq / max(n_train, 1) - m_en**2, 0.0)))}
    meta["built"] = {"time": time.strftime("%Y-%m-%d %H:%M:%S"), "merge_seconds": round(time.time() - t0, 1)}
    _atomic_write_text(out / "meta.json", json.dumps(meta, ensure_ascii=False, indent=1))
    _log(f"merge fertig: {len(entries)} Äußerungen, {meta['hours']:.2f} h, complete={meta['complete']}")
    return meta


# --------------------------------------------------------------------------------------------------
# Stufe 4: Konsistenzprüfung
# --------------------------------------------------------------------------------------------------
def verify(out: Path, n_check: int = 30, seed: int = 0) -> list[str]:
    """Prüft Offsets (lückenlos), Dateigrößen, Summen und rechnet Stichproben neu. Liefert Fehlerliste (leer = ok)."""
    from stimme.audio.features import tts_mel_energy

    errs: list[str] = []
    meta = json.loads((out / "meta.json").read_text())
    entries = [json.loads(line) for line in (out / "manifest.jsonl").read_text(encoding="utf-8").splitlines()]
    if len(entries) != meta["n_utterances"]:
        errs.append("n_utterances in meta.json passt nicht zum Manifest")
    w_expect = f_expect = 0
    for e in entries:
        if e["wav_offset"] != w_expect:
            errs.append(f"wav_offset-Lücke bei {e['id']}")
            break
        if e["mel_offset"] != f_expect:
            errs.append(f"mel_offset-Lücke bei {e['id']}")
            break
        if e["n_frames"] != e["n_samples"] // HOP + 1:
            errs.append(f"n_frames != n_samples//hop+1 bei {e['id']}")
        w_expect += e["n_samples"]
        f_expect += e["n_frames"]
    if len({e["id"] for e in entries}) != len(entries):
        errs.append("doppelte IDs")
    if (out / "wav22k.i16").stat().st_size != w_expect * 2:
        errs.append(f"wav22k.i16: Größe {(out / 'wav22k.i16').stat().st_size} != {w_expect * 2}")
    if (out / "mel.f16").stat().st_size != f_expect * N_MELS * 2:
        errs.append("mel.f16: Größe passt nicht zur Summe der n_frames")
    for name in ("energy.f16", "f0.f16"):
        if (out / name).exists() and (out / name).stat().st_size != f_expect * 2:
            errs.append(f"{name}: Größe passt nicht zur Summe der n_frames")
    if meta["n_samples"] != w_expect or meta["n_frames"] != f_expect:
        errs.append("Summen in meta.json passen nicht")
    split_n = Counter(e["split"] for e in entries)
    for k, v in meta["splits"].items():
        if split_n.get(k, 0) != v["n_utterances"]:
            errs.append(f"Split {k}: Zählung im Manifest {split_n.get(k, 0)} != meta {v['n_utterances']}")
    # Stichproben: Mel/Energie aus wav22k.i16 neu berechnen
    wav = np.memmap(out / "wav22k.i16", dtype=np.int16, mode="r")
    mel = np.memmap(out / "mel.f16", dtype=np.float16, mode="r", shape=(f_expect, N_MELS))
    en = np.memmap(out / "energy.f16", dtype=np.float16, mode="r", shape=(f_expect,))
    rng = np.random.default_rng(seed)
    max_mel_err = max_en_rel = 0.0
    for i in rng.choice(len(entries), size=min(n_check, len(entries)), replace=False):
        e = entries[int(i)]
        pcm = np.asarray(wav[e["wav_offset"] : e["wav_offset"] + e["n_samples"]])
        m, en_ref = tts_mel_energy(pcm)
        err = float(np.abs(np.asarray(mel[e["mel_offset"] : e["mel_offset"] + e["n_frames"]], dtype=np.float32) - m.numpy()).max())
        max_mel_err = max(max_mel_err, err)
        rel = np.abs(np.asarray(en[e["mel_offset"] : e["mel_offset"] + e["n_frames"]], dtype=np.float32) - en_ref.numpy()) / np.maximum(en_ref.numpy(), 1e-3)
        max_en_rel = max(max_en_rel, float(rel.max()))
    if max_mel_err > 0.03:  # float16-Rundung bei |x| <= 12 liegt unter 0,01
        errs.append(f"Mel-Stichprobe weicht ab (max {max_mel_err:.4f})")
    if max_en_rel > 0.01:
        errs.append(f"Energie-Stichprobe weicht ab (max rel. {max_en_rel:.4f})")
    _log(f"verify: {len(entries)} Äußerungen, Offsets lückenlos={not any('Lücke' in x for x in errs)}, max Mel-Abweichung {max_mel_err:.4f}, max Energie rel. {max_en_rel:.5f}")
    return errs


# --------------------------------------------------------------------------------------------------
def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0], formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--stage", choices=["all", "shards", "f0", "merge", "verify"], default="all")
    ap.add_argument("--lang", choices=["de", "en"], default=None, help="Sprache (Standard: aus --source; de = thorsten, en = ljspeech)")
    ap.add_argument("--source", choices=sorted(SOURCES), default=None, help="Datenquelle (Standard: thorsten bei de, ljspeech bei en)")
    ap.add_argument("--raw", type=Path, default=None, help="Verzeichnis mit den Parquet-Shards (Standard: $STIMME_DATA/raw/<Quelle>)")
    ap.add_argument("--out", type=Path, default=None, help="Ausgabeverzeichnis (Standard: $STIMME_DATA/tts bzw. tts_en)")
    ap.add_argument("--workers", type=int, default=2, help=f"parallele Prozesse (höchstens {MAX_WORKERS})")
    ap.add_argument("--limit-per-shard", type=int, default=None, help="nur die ersten N Äußerungen je Shard (Tests)")
    ap.add_argument("--exclude-mics", default="", help="kommagetrennte Mikrofone, die split='excluded' bekommen")
    for k, v in DEFAULTS.items():
        ap.add_argument("--" + k.replace("_", "-"), type=type(v), default=v)
    args = ap.parse_args(argv)
    source = args.source or ("ljspeech" if args.lang == "en" else "thorsten")
    if args.lang == "en" and source != "ljspeech" or args.lang == "de" and source != "thorsten":
        raise SystemExit(f"--lang {args.lang} passt nicht zu --source {source}")
    if args.raw is None:
        args.raw = RAW / SOURCES[source]["raw"]
    if args.out is None:
        args.out = DATA / SOURCES[source]["out"]
    p = {k: getattr(args, k) for k in DEFAULTS}
    p["source"] = source
    if source == "ljspeech":
        p["n_val"], p["n_test"] = (100 if args.n_val == DEFAULTS["n_val"] else args.n_val), (100 if args.n_test == DEFAULTS["n_test"] else args.n_test)
    workers = max(1, min(args.workers, MAX_WORKERS))
    out: Path = args.out
    work = out / "_work"
    work.mkdir(parents=True, exist_ok=True)
    paths = shard_paths(args.raw)
    exclude = {m for m in args.exclude_mics.split(",") if m}
    T0 = time.time()
    timings_path = work / "timings.json"
    timings = json.loads(timings_path.read_text()) if timings_path.exists() else {}
    ctx = mp.get_context("spawn")

    if args.stage in ("all", "shards"):
        t = time.time()
        jobs = [(i, str(pth), str(work), p, args.limit_per_shard) for i, pth in enumerate(paths)]
        _log(f"Stufe shards: {len(jobs)} Shards, {workers} Prozess(e)")
        with ctx.Pool(workers, initializer=_worker_init) as pool:
            for _ in pool.imap_unordered(process_shard, jobs):
                pass
        timings["shards_s"] = round(time.time() - t, 1)
    if args.stage in ("all", "f0"):
        t = time.time()
        _log(f"Stufe f0: {len(paths)} Shards, {workers} Prozess(e)")
        with ctx.Pool(workers, initializer=_worker_init) as pool:
            for _ in pool.imap_unordered(f0_shard, [(i, str(work)) for i in range(len(paths))]):
                pass
        timings["f0_s"] = round(time.time() - t, 1)
    timings_path.write_text(json.dumps(timings))
    if args.stage in ("all", "merge"):
        _worker_init()
        meta = merge(out, work, args.raw, p, exclude)
        meta["built"]["timings_s"] = timings
        _atomic_write_text(out / "meta.json", json.dumps(meta, ensure_ascii=False, indent=1))
    if args.stage in ("all", "verify"):
        _worker_init()
        errs = verify(out)
        if errs:
            for e in errs:
                _log("FEHLER: " + e)
            return 1
        _log("verify: alles konsistent")
    _log(f"Gesamtdauer dieser Ausführung: {(time.time() - T0) / 60:.1f} min")
    return 0


if __name__ == "__main__":
    sys.exit(main())
