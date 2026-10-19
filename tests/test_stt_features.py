"""Tests für STT-Merkmale (stimme.audio.stt_features) und die Mini-Pipeline prepare_stt_data."""
from __future__ import annotations

import importlib.util
import io
import json
import math
from pathlib import Path

import numpy as np
import pytest
import torch

from stimme.audio.stt_features import (
    Q_MAX,
    Q_MIN,
    Q_STEP,
    dequantize_fbank,
    mel_filterbank,
    n_frames_for,
    quant_meta,
    quantize_fbank,
    stt_fbank,
    stt_fbank_batch,
)
from stimme.config import STT, STT_DATA

REPO = Path(__file__).resolve().parents[1]


# ------------------------------------------------------------- Referenz ----


def _hz2mel(f):
    return f / (200 / 3) if f < 1000 else 15 + math.log(f / 1000) / (math.log(6.4) / 27)


def _mel2hz(m):
    return m * (200 / 3) if m < 15 else 1000 * math.exp((math.log(6.4) / 27) * (m - 15))


def reference_fbank(wav: np.ndarray) -> np.ndarray:
    """Unabhängige, langsame Referenz: explizite Schleifen, np.fft, Dreiecke einzeln berechnet (float64)."""
    wav = wav.astype(np.float64)
    n_fft, win, hop, n_mels = STT.n_fft, STT.win, STT.hop, STT.n_mels
    xp = np.pad(wav, (n_fft // 2, n_fft // 2), mode="reflect")
    w = 0.5 - 0.5 * np.cos(2 * np.pi * np.arange(win) / win)  # periodisches Hann
    wfull = np.zeros(n_fft)
    wfull[(n_fft - win) // 2 : (n_fft - win) // 2 + win] = w
    mel_pts = [_mel2hz(m) for m in np.linspace(_hz2mel(STT.fmin), _hz2mel(STT.fmax), n_mels + 2)]
    bins = np.arange(n_fft // 2 + 1) * STT.sr / n_fft
    n_frames = len(wav) // hop + 1
    out = np.zeros((n_frames, n_mels))
    for t in range(n_frames):
        spec = np.fft.rfft(xp[t * hop : t * hop + n_fft] * wfull)
        power = spec.real**2 + spec.imag**2
        for m in range(n_mels):
            lo, c, hi = mel_pts[m], mel_pts[m + 1], mel_pts[m + 2]
            e = 0.0
            for k, f in enumerate(bins):
                if lo < f <= c:
                    e += (f - lo) / (c - lo) * power[k]
                elif c < f < hi:
                    e += (hi - f) / (hi - c) * power[k]
            out[t, m] = math.log(max(e, STT.log_floor))
    return out


def test_constants_from_config():
    assert (STT.sr, STT.n_fft, STT.win, STT.hop, STT.n_mels, STT.fmin, STT.fmax) == (16000, 512, 400, 160, 80, 20.0, 7600.0)


@pytest.mark.parametrize("n", [0, 1, 100, 159, 160, 161, 4000, 16000, 16001, 32123])
def test_shape_and_dtype(n):
    rng = np.random.default_rng(n)
    f = stt_fbank(rng.standard_normal(n).astype(np.float32) * 0.1)
    assert f.shape == (n // 160 + 1, 80) == (n_frames_for(n), 80)
    assert f.dtype == torch.float32
    assert torch.isfinite(f).all()
    assert float(f.min()) >= math.log(1e-6) - 1e-5


def test_matches_reference():
    rng = np.random.default_rng(1)
    t = np.arange(8000) / 16000
    wav = (0.3 * np.sin(2 * np.pi * 440 * t) + 0.05 * rng.standard_normal(8000) + 0.2 * np.sin(2 * np.pi * 2600 * t) * (t > 0.25)).astype(
        np.float32
    )
    got = stt_fbank(wav).numpy()
    ref = reference_fbank(wav)
    assert got.shape == ref.shape
    # float32 gegen float64; Bänder ohne Energie liegen am Floor und stimmen exakt
    assert np.abs(got - ref).max() < 2e-3


def test_silence_is_floor_and_sine_peaks_in_right_band():
    assert np.allclose(stt_fbank(np.zeros(3200, dtype=np.float32)).numpy(), math.log(1e-6))
    t = np.arange(16000) / 16000
    for f0 in (300.0, 1000.0, 3000.0, 6000.0):
        feat = stt_fbank((0.5 * np.sin(2 * np.pi * f0 * t)).astype(np.float32)).numpy()[50:-50].mean(0)
        pts = np.array([_mel2hz(m) for m in np.linspace(_hz2mel(20), _hz2mel(7600), 82)])
        centers = pts[1:-1]
        assert abs(centers[int(feat.argmax())] - f0) < 0.08 * f0 + 40


def test_filterbank_properties():
    fb = mel_filterbank()
    assert fb.shape == (80, 257)
    assert (fb >= 0).all() and 0.5 < fb.max() <= 1.0 + 1e-12  # Dreiecke mit Spitzenwert <= 1
    assert (fb.sum(1) > 0).all()  # kein leeres Filter
    centers = (fb * np.arange(257)).sum(1) / fb.sum(1)
    assert (np.diff(centers) > 0).all()  # Schwerpunkte steigen monoton
    freqs = np.arange(257) * 16000 / 512
    assert freqs[np.nonzero(fb.sum(0))[0][0]] >= 20 - 31.25 and freqs[np.nonzero(fb.sum(0))[0][-1]] <= 7600 + 31.25


def test_input_types_and_batch():
    rng = np.random.default_rng(2)
    x = (rng.standard_normal(4800) * 0.1).astype(np.float32)
    a = stt_fbank(x)
    assert torch.allclose(a, stt_fbank(torch.from_numpy(x)))
    pcm = (x * 32768).astype(np.int16)
    assert torch.allclose(stt_fbank(pcm), stt_fbank(pcm.astype(np.float32) / 32768), atol=1e-6)
    b = stt_fbank(np.stack([x, x * 0.5]))
    assert b.shape == (2, 4800 // 160 + 1, 80)
    assert torch.allclose(b[0], a, atol=1e-5) and torch.allclose(b[1], stt_fbank(x * 0.5), atol=1e-5)
    lst = stt_fbank_batch([x, x[:1600]])
    assert lst[0].shape[0] == 31 and lst[1].shape[0] == 11


# ---------------------------------------------------------- Quantisierung ----


def test_quantization_error_small():
    rng = np.random.default_rng(3)
    t = np.arange(32000) / 16000
    wav = (0.2 * np.sin(2 * np.pi * 200 * t) * (1 + np.sin(2 * np.pi * 3 * t)) + 0.02 * rng.standard_normal(32000)).astype(np.float32)
    f = stt_fbank(wav)
    q = quantize_fbank(f)
    assert q.dtype == np.uint8 and q.shape == tuple(f.shape)
    err = (dequantize_fbank(q) - f).abs()
    assert float(err.mean()) < 0.05
    assert float(err.max()) <= Q_STEP / 2 + 1e-5
    # Fehler gegenüber der float16-Speicherung (Alternative zu uint8): ebenfalls im Mittel < 0,05
    err16 = (dequantize_fbank(q) - f.half().float()).abs()
    assert float(err16.mean()) < 0.05


def test_quantization_clipping_and_idempotence():
    x = np.array([[-50.0, -14.0, 0.0, 11.5, 40.0]], dtype=np.float32)
    q = quantize_fbank(x)
    assert q.tolist() == [[0, 0, 140, 255, 255]]
    allq = np.arange(256, dtype=np.uint8)[None]
    assert np.array_equal(quantize_fbank(dequantize_fbank(allq)), allq)
    assert abs(Q_MAX - (Q_MIN + 255 * Q_STEP)) < 1e-9
    assert Q_MIN <= math.log(STT.log_floor)  # der Floor ist darstellbar
    m = quant_meta()
    assert m["q_min"] == Q_MIN and m["q_step"] == Q_STEP and m["dtype"] == "uint8"


def test_dequantize_readonly_memmap(tmp_path):
    p = tmp_path / "x.u8"
    np.arange(160, dtype=np.uint8).tofile(p)
    mm = np.memmap(p, dtype=np.uint8, mode="r").reshape(-1, 80)
    d = dequantize_fbank(mm[1:2])
    assert d.shape == (1, 80) and d.dtype == torch.float32


# -------------------------------------------------- Mini-Pipeline (synthetisch) ----


def _load_prepare():
    spec = importlib.util.spec_from_file_location("prepare_stt_data", REPO / "scripts" / "prepare_stt_data.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _opus_bytes(x: np.ndarray) -> bytes:
    import soundfile as sf

    b = io.BytesIO()
    sf.write(b, x, 16000, format="OGG", subtype="OPUS")
    return b.getvalue()


def _make_parquet(path: Path, speakers: list[str], n_per_spk: int, seed: int, with_bad: bool = False):
    import pyarrow as pa
    import pyarrow.parquet as pq

    rng = np.random.default_rng(seed)
    words = "die kleine katze schläft auf dem warmen sofa und träumt von großen mäusen im garten".split()
    rows = []
    for spk in speakers:
        for k in range(n_per_spk):
            dur = float(rng.uniform(1.5, 3.0))
            n = int(dur * 16000)
            t = np.arange(n) / 16000
            x = (0.2 * np.sin(2 * np.pi * rng.uniform(150, 400) * t) + 0.02 * rng.standard_normal(n)).astype(np.float32)
            n_chars = int(dur * 14)
            text = ""
            while len(text) < n_chars:
                text += words[int(rng.integers(len(words)))] + " "
            rows.append(dict(id=f"{spk}_1_{k:03d}", transcript=text.strip(), speaker_id=spk, audio_duration=n / 16000, wav=x))
    if with_bad:
        x = (0.1 * rng.standard_normal(16000 * 2)).astype(np.float32)
        spk = speakers[0]
        rows += [
            dict(id=f"{spk}_9_001", transcript="geht's nicht gut heute abend mit uns beiden zusammen", speaker_id=spk, audio_duration=2.0, wav=x),  # Apostroph
            dict(id=f"{spk}_9_002", transcript="", speaker_id=spk, audio_duration=2.0, wav=x),  # leer
            dict(id=f"{spk}_9_003", transcript="zu", speaker_id=spk, audio_duration=2.0, wav=x),  # < 3 Zeichen/s
            dict(id=f"{spk}_9_004", transcript="kurz", speaker_id=spk, audio_duration=0.5, wav=x[:8000]),  # zu kurz
            dict(id=f"{spk}_9_005", transcript="a " * 30, speaker_id=spk, audio_duration=18.0, wav=np.tile(x, 9)),  # zu lang
        ]
    table = pa.table(
        {
            "audio": pa.array([{"bytes": _opus_bytes(r["wav"]), "path": r["id"] + ".opus"} for r in rows]),
            "transcript": [r["transcript"] for r in rows],
            "audio_duration": [r["audio_duration"] for r in rows],
            "speaker_id": [r["speaker_id"] for r in rows],
            "chapter_id": ["1"] * len(rows),
            "file": [r["id"] + ".opus" for r in rows],
            "id": [r["id"] for r in rows],
        }
    )
    pq.write_table(table, path, row_group_size=8)


@pytest.fixture(scope="module")
def synthetic_raw(tmp_path_factory):
    raw = tmp_path_factory.mktemp("raw_mls")
    _make_parquet(raw / "train-a.parquet", ["11", "12"], 12, 1, with_bad=True)
    _make_parquet(raw / "train-b.parquet", ["13", "14"], 12, 2)
    _make_parquet(raw / "dev.parquet", ["21", "22", "23"], 10, 3)
    _make_parquet(raw / "test.parquet", ["31", "32", "33"], 10, 4)
    return raw


def test_mini_pipeline(synthetic_raw, tmp_path):
    prep = _load_prepare()
    out = tmp_path / "stt"
    meta = prep.prepare(synthetic_raw, out, train_shards=["train-a", "train-b"], n_eval=10, workers=1, rg_per_unit=2, keep_parts=True)
    meta2 = json.loads((out / "meta.json").read_text())
    assert meta2["fbank"]["shape"][1] == 80
    # Splits & Zählungen
    assert meta["splits"]["train"]["utterances"] == 48 and meta["splits"]["dev"]["utterances"] == 10 and meta["splits"]["test"]["utterances"] == 10
    rej = meta["splits"]["train"]["rejected"]
    assert rej.get("bad_chars") == 1 and rej.get("empty_text") == 1 and rej.get("cps_low") == 1
    assert rej.get("too_short") == 1 and rej.get("too_long") == 1
    # Sprecher disjunkt
    assert meta["speaker_overlap"]["train_dev"] == 0 and meta["speaker_overlap"]["train_test"] == 0 and meta["speaker_overlap"]["dev_test"] == 0
    assert meta["splits"]["train"]["speakers"] == 4 and meta["splits"]["dev"]["speakers"] >= 1
    # Manifeste und fbank-Datei konsistent
    fb = np.memmap(out / "fbank.u8", dtype=np.uint8, mode="r").reshape(-1, 80)
    assert fb.shape[0] == meta["fbank"]["shape"][0]
    expect = 0
    all_rows = {}
    for split in ("train", "dev", "test"):
        rows = [json.loads(l) for l in open(out / f"{split}.jsonl", encoding="utf-8")]
        assert rows and set(rows[0]) == {"id", "text", "speaker", "n_frames", "offset"}
        for r in rows:
            assert r["offset"] == expect
            expect += r["n_frames"]
            assert set(r["text"]) <= set("abcdefghijklmnopqrstuvwxyzäöüß ") and r["text"] == r["text"].strip() and "  " not in r["text"]
            all_rows[r["id"]] = r
    assert expect == fb.shape[0]
    # Merkmale einer Äußerung stimmen mit direkter Berechnung überein
    import pyarrow.parquet as pq
    import soundfile as sf

    r = next(iter(r for r in all_rows.values() if r["id"].startswith("13_")))
    row = pq.read_table(synthetic_raw / "train-b.parquet", filters=[("id", "=", r["id"])]).to_pylist()[0]
    wav, sr = sf.read(io.BytesIO(row["audio"]["bytes"]), dtype="float32")
    direct = stt_fbank(wav)
    assert direct.shape[0] == r["n_frames"]
    got = dequantize_fbank(np.asarray(fb[r["offset"] : r["offset"] + r["n_frames"]]))
    assert float((got - direct).abs().mean()) < 0.05
    # globale Statistik nach Dequantisierung
    tr = [json.loads(l) for l in open(out / "train.jsonl", encoding="utf-8")]
    allf = np.concatenate([np.asarray(fb[r["offset"] : r["offset"] + r["n_frames"]]) for r in tr]).astype(np.float64) * Q_STEP + Q_MIN
    assert np.allclose(allf.mean(0), meta["feat_mean"], atol=2e-4) and np.allclose(allf.std(0), meta["feat_std"], atol=2e-4)
    assert meta["quant"]["q_step"] == Q_STEP and meta["quant"]["q_min"] == Q_MIN
    assert (out / "prepare.log").exists()
    # Hunderte Sekunden Audio -> Stunden stimmen größenordnungsmäßig
    hrs = meta["splits"]["train"]["frames"] / 100 / 3600
    assert abs(meta["splits"]["train"]["hours"] - hrs) < 1e-3

    # Text-Refresh ändert nichts, solange der Normalisierer gleich bleibt
    before_txt = (out / "train.jsonl").read_text(encoding="utf-8")
    st = prep.refresh_text(synthetic_raw, out, train_shards=["train-a", "train-b"])
    assert st["changed"] == 0 and (out / "train.jsonl").read_text(encoding="utf-8") == before_txt

    # Dev/Test: deterministische Auswahl
    dev_ids = [json.loads(l)["id"] for l in open(out / "dev.jsonl", encoding="utf-8")]
    out2 = tmp_path / "stt2"
    prep.prepare(synthetic_raw, out2, train_shards=["train-a", "train-b"], n_eval=10, workers=1, rg_per_unit=3, keep_parts=False)
    assert dev_ids == [json.loads(l)["id"] for l in open(out2 / "dev.jsonl", encoding="utf-8")]
    assert (out / "fbank.u8").read_bytes() == (out2 / "fbank.u8").read_bytes()  # unabhängig von der Einheitengröße
    assert not (out2 / "parts").exists()

    # Resume: Fertig-Marker einer Einheit löschen, neu laufen lassen -> identisches Ergebnis, nur diese Einheit neu
    (out / "meta.json").unlink()
    marker = sorted((out / "parts").glob("train__train-a__*.json"))[0]
    marker.unlink()
    before = {p.name: p.stat().st_mtime_ns for p in (out / "parts").glob("*__*.json")}
    prep.prepare(synthetic_raw, out, train_shards=["train-a", "train-b"], n_eval=10, workers=1, rg_per_unit=2, keep_parts=True)
    assert marker.exists()
    assert all(p.stat().st_mtime_ns == before[p.name] for p in (out / "parts").glob("*__*.json") if p.name in before)
    assert (out / "fbank.u8").read_bytes() == (out2 / "fbank.u8").read_bytes()


# ------------------------------------------------ echte Daten (nur falls vorhanden) ----


@pytest.mark.skipif(not (STT_DATA / "meta.json").exists(), reason="stt/meta.json nicht vorhanden")
def test_real_dataset_consistent():
    meta = json.loads((STT_DATA / "meta.json").read_text())
    size = (STT_DATA / "fbank.u8").stat().st_size
    assert size == meta["fbank"]["shape"][0] * 80
    assert len(meta["feat_mean"]) == 80 and len(meta["feat_std"]) == 80 and min(meta["feat_std"]) > 0
    n = 0
    for split in ("train", "dev", "test"):
        prev_end = n
        for i, line in enumerate(open(STT_DATA / f"{split}.jsonl", encoding="utf-8")):
            r = json.loads(line)
            if i == 0:
                assert r["offset"] == prev_end
            assert r["n_frames"] > 100 and r["text"]
            n = r["offset"] + r["n_frames"]
    assert n == meta["fbank"]["shape"][0]
    ov = meta["speaker_overlap"]
    assert ov["train_dev"] == ov["train_test"] == ov["dev_test"] == 0
