"""Tests für stimme.audio.io und die Mini-Variante von scripts/prepare_tts_data.py (Manifest/Memmap-Konsistenz)."""
from __future__ import annotations

import importlib.util
import io
import json
import math
import os
from pathlib import Path

import numpy as np
import pytest
import soundfile as sf

from stimme.audio import io as aio


# --------------------------------------------------------------------------------------------------
# PCM-Helfer
# --------------------------------------------------------------------------------------------------
def test_pcm16_roundtrip_exact():
    x = np.arange(-32768, 32768, dtype=np.int16)
    f = aio.pcm16_to_float(x)
    assert f.dtype == np.float32 and f.min() == -1.0 and f.max() < 1.0
    np.testing.assert_array_equal(aio.float_to_pcm16(f), x)


def test_float_to_pcm16_clips_and_rounds():
    y = aio.float_to_pcm16(np.array([2.0, -2.0, 0.0, 1.0 / 32768.0 * 0.4, 1.0 / 32768.0 * 0.6]))
    assert y.dtype == np.int16
    assert list(y) == [32767, -32768, 0, 0, 1]


# --------------------------------------------------------------------------------------------------
# Laden / Speichern
# --------------------------------------------------------------------------------------------------
def _tone(sr: int, f: float = 440.0, dur: float = 0.5, amp: float = 0.5) -> np.ndarray:
    t = np.arange(int(sr * dur)) / sr
    return (amp * np.sin(2 * np.pi * f * t)).astype(np.float32)


def test_save_load_roundtrip_path_and_bytes(tmp_path):
    x = _tone(22050)
    p = tmp_path / "a" / "t.wav"
    aio.save_wav(p, x, 22050)
    info = sf.info(str(p))
    assert info.subtype == "PCM_16" and info.samplerate == 22050 and info.channels == 1
    y, sr = aio.load_audio(p)
    assert sr == 22050 and y.dtype == np.float32 and y.shape == x.shape
    assert np.abs(y - x).max() <= 1.0 / 32768 + 1e-7
    y2, sr2 = aio.load_audio(p.read_bytes())
    np.testing.assert_array_equal(y, y2)
    y3, _ = aio.load_audio(str(p))
    np.testing.assert_array_equal(y, y3)


def test_save_wav_accepts_int16_unchanged(tmp_path):
    pcm = (np.arange(1000) - 500).astype(np.int16)
    aio.save_wav(tmp_path / "i.wav", pcm, 16000)
    back, _ = sf.read(str(tmp_path / "i.wav"), dtype="int16")
    np.testing.assert_array_equal(back, pcm)


def test_stereo_is_mixed_to_mono():
    left, right = _tone(16000, 300), _tone(16000, 300, amp=0.1)
    buf = io.BytesIO()
    sf.write(buf, np.stack([left, right], 1), 16000, format="WAV", subtype="FLOAT")
    y, sr = aio.load_audio(buf.getvalue())
    assert y.ndim == 1 and sr == 16000
    np.testing.assert_allclose(y, (left + right) / 2, atol=1e-6)


def test_load_flac_bytes_and_target_rate():
    x = _tone(44100, 1000, dur=0.3)
    buf = io.BytesIO()
    sf.write(buf, x, 44100, format="FLAC", subtype="PCM_16")
    y, sr = aio.load_audio(buf.getvalue(), sr=22050)
    assert sr == 22050 and len(y) == math.ceil(len(x) / 2)


def test_load_opus_if_available():
    x = _tone(16000, 500, dur=0.4)
    buf = io.BytesIO()
    try:
        sf.write(buf, x, 16000, format="OGG", subtype="OPUS")
    except Exception:
        pytest.skip("libsndfile ohne Opus-Schreibunterstützung")
    y, sr = aio.load_audio(buf.getvalue())
    assert sr in (16000, 48000) and y.ndim == 1 and len(y) > 0


# --------------------------------------------------------------------------------------------------
# Resampling
# --------------------------------------------------------------------------------------------------
@pytest.mark.parametrize("sr0,sr1", [(44100, 22050), (16000, 22050), (22050, 16000), (48000, 22050), (22050, 44100)])
def test_resample_length_is_exact_ratio(sr0, sr1):
    for n in (1000, 12345):
        y = aio.resample(np.random.default_rng(0).standard_normal(n).astype(np.float32), sr0, sr1)
        assert len(y) == math.ceil(n * sr1 / sr0)
        assert y.dtype == np.float32


def test_resample_preserves_tone_energy_and_amplitude():
    x = _tone(44100, 1000, dur=1.0, amp=0.5)
    y = aio.resample(x, 44100, 22050)
    core = y[2000:-2000]
    assert abs(np.sqrt(np.mean(core**2)) - 0.5 / np.sqrt(2)) < 0.005


@pytest.mark.parametrize("sr0,sr1", [(44100, 22050), (16000, 22050), (22050, 16000), (48000, 22050), (22050, 44100), (44100, 16000)])
def test_resample_gain_is_unity_for_all_ratios(sr0, sr1):
    # Regression: ``resample_poly`` skaliert den FIR selbst mit ``up``; ein vorskaliertes Filter ergäbe Gain ``up**2``
    f = 0.1 * min(sr0, sr1)  # Ton deutlich im Durchlassbereich
    t = np.arange(sr0) / sr0
    x = (0.5 * np.sin(2 * np.pi * f * t)).astype(np.float32)
    y = aio.resample(x, sr0, sr1)
    core = y[len(y) // 10 : -len(y) // 10]
    assert abs(np.sqrt(np.mean(core**2)) / (0.5 / np.sqrt(2)) - 1) < 0.01
    # Gleichanteil bleibt ebenfalls erhalten
    dc = aio.resample(np.full(sr0 // 2, 0.25, np.float32), sr0, sr1)
    assert abs(float(np.median(dc)) - 0.25) < 0.005


def test_resample_suppresses_alias_above_new_nyquist():
    # 14 kHz-Ton bei 44,1 kHz liegt über der neuen Nyquist (11,025 kHz) und muss stark gedämpft werden
    x = _tone(44100, 14000, dur=1.0, amp=0.5)
    y = aio.resample(x, 44100, 22050)
    assert np.sqrt(np.mean(y[2000:-2000] ** 2)) < 0.5 / np.sqrt(2) * 10 ** (-60 / 20)


def test_resample_identity_and_empty():
    x = _tone(22050)
    assert aio.resample(x, 22050, 22050) is x or np.array_equal(aio.resample(x, 22050, 22050), x)
    assert aio.resample(np.zeros(0, np.float32), 44100, 22050).size == 0


def test_resample_uses_exact_gcd_ratio():
    # 44100 -> 16000: ggT 100 -> 160/441; ein Ton muss exakt die richtige Frequenz behalten
    x = _tone(44100, 2000, dur=1.0)
    y = aio.resample(x, 44100, 16000)
    spec = np.abs(np.fft.rfft(y[1000:-1000] * np.hanning(len(y) - 2000)))
    freq = np.argmax(spec) * 16000 / (len(y) - 2000)
    assert abs(freq - 2000) < 2.0


# --------------------------------------------------------------------------------------------------
# Mini-Datensatz: scripts/prepare_tts_data.py (Manifest- und Memmap-Konsistenz)
# --------------------------------------------------------------------------------------------------
SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "prepare_tts_data.py"


def _load_script():
    spec = importlib.util.spec_from_file_location("prepare_tts_data", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _voiced(sr: int, dur: float, f0: float, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    t = np.arange(int(sr * dur)) / sr
    f = f0 * (1 + 0.1 * np.sin(2 * np.pi * 1.5 * t))
    ph = 2 * np.pi * np.cumsum(f) / sr
    x = sum(np.sin(h * ph) / h for h in range(1, 15))
    x = 0.3 * x / np.abs(x).max() * np.minimum(1.0, np.minimum(t, dur - t) / 0.05)
    return (x + 0.002 * rng.standard_normal(len(t))).astype(np.float32)


def _make_parquet(path: Path) -> list[dict]:
    import pyarrow as pa
    import pyarrow.parquet as pq

    from stimme.audio.io import to_wav_bytes

    specs = [  # (id, text, dauer, f0, mikrofon)
        ("u0", "Das ist ein Test, ganz einfach.", 2.0, 110, "good_rodePodcaster"),
        ("u1", "Noch ein längerer Satz für den Test?", 2.5, 130, "good_rodePodcaster"),
        ("u2", "Kurz und gut.", 1.2, 150, "good_rodePodcaster"),
        ("u3", "Zu kurz.", 0.3, 120, "good_rodePodcaster"),  # < 0,8 s -> verworfen
        ("u4", "", 1.5, 120, "good_rodePodcaster"),  # leerer Text -> verworfen
        ("u5", "Dies ist ein extrem langer Text der unmöglich in dieser Zeit gesprochen werden kann", 1.0, 120, "good_rodePodcaster"),  # cps zu hoch
        ("u6", "Zweiter Sprecher am Headset spricht hier.", 3.0, 100, "bad_usbHeadset"),
        ("u7", "Und noch einmal ganz normal gesprochen.", 2.2, 170, "good_rodePodcaster"),
    ]
    rows = {"audio": [], "id": [], "text": [], "microphone": []}
    for i, (uid, text, dur, f0, mic) in enumerate(specs):
        rows["audio"].append({"bytes": to_wav_bytes(_voiced(44100, dur, f0, i), 44100), "path": uid + ".wav"})
        rows["id"].append(uid)
        rows["text"].append(text)
        rows["microphone"].append(mic)
    pq.write_table(pa.table(rows), path)
    return [dict(zip(("id", "text", "dur", "f0", "mic"), s)) for s in specs]


@pytest.fixture(scope="module")
def mini_dataset(tmp_path_factory):
    prep = _load_script()
    root = tmp_path_factory.mktemp("mini_tts")
    raw, out = root / "raw", root / "out"
    raw.mkdir()
    _make_parquet(raw / "train-00000-of-00001.parquet")
    work = out / "_work"
    work.mkdir(parents=True)
    p = dict(prep.DEFAULTS, n_val=1, n_test=1)
    prep.process_shard((0, str(raw / "train-00000-of-00001.parquet"), str(work), p, None))
    prep.merge(out, work, raw, p, set())
    return prep, out, work, raw, p


def test_mini_filtering_and_manifest(mini_dataset):
    prep, out, work, raw, p = mini_dataset
    entries = [json.loads(line) for line in (out / "manifest.jsonl").read_text(encoding="utf-8").splitlines()]
    rejected = {json.loads(line)["id"]: json.loads(line)["reason"] for line in (out / "rejected.jsonl").read_text(encoding="utf-8").splitlines()}
    assert [e["id"] for e in entries] == ["u0", "u1", "u2", "u6", "u7"]
    assert rejected == {"u3": "too_short", "u4": "empty_text", "u5": "cps_too_high"}
    assert {e["split"] for e in entries} == {"train", "val", "test"}
    assert [e["split"] for e in entries].count("val") == 1 and [e["split"] for e in entries].count("test") == 1
    # Kopfhörer-Mikrofon darf nie in val/test landen
    assert next(e for e in entries if e["id"] == "u6")["split"] == "train"
    for e in entries:
        assert set(e) >= {"id", "text", "split", "n_samples", "wav_offset", "n_frames", "mel_offset", "duration", "microphone"}
        assert e["n_frames"] == e["n_samples"] // 256 + 1


def test_mini_offsets_gapless_and_sizes(mini_dataset):
    prep, out, work, raw, p = mini_dataset
    entries = [json.loads(line) for line in (out / "manifest.jsonl").read_text(encoding="utf-8").splitlines()]
    meta = json.loads((out / "meta.json").read_text())
    w = f = 0
    for e in entries:
        assert e["wav_offset"] == w and e["mel_offset"] == f
        w += e["n_samples"]
        f += e["n_frames"]
    assert (out / "wav22k.i16").stat().st_size == 2 * w == 2 * meta["n_samples"]
    assert (out / "mel.f16").stat().st_size == 2 * 80 * f == 2 * 80 * meta["n_frames"]
    assert (out / "energy.f16").stat().st_size == 2 * f
    assert meta["n_utterances"] == len(entries)
    assert sum(s["n_utterances"] for s in meta["splits"].values()) == len(entries)
    assert len(meta["mel_mean"]) == len(meta["mel_std"]) == 80 and min(meta["mel_std"]) > 0
    assert meta["complete"] is False and meta["f0"] is None  # F0-Stufe lief noch nicht


def test_mini_mel_matches_recomputation_and_text_is_original(mini_dataset):
    prep, out, work, raw, p = mini_dataset
    errs = prep.verify(out, n_check=5)
    assert errs == []
    entries = [json.loads(line) for line in (out / "manifest.jsonl").read_text(encoding="utf-8").splitlines()]
    assert entries[0]["text"] == "Das ist ein Test, ganz einfach."  # Groß-/Kleinschreibung und Interpunktion bleiben


def test_mini_split_is_deterministic_by_id_hash(mini_dataset):
    prep, out, work, raw, p = mini_dataset
    entries = [json.loads(line) for line in (out / "manifest.jsonl").read_text(encoding="utf-8").splitlines()]
    s1 = prep._split_ids(entries, 1, 1)
    s2 = prep._split_ids(list(reversed(entries)), 1, 1)
    assert s1 == s2


def test_mini_f0_stage_and_complete_meta(mini_dataset):
    pytest.importorskip("stimme.audio.f0")
    prep, out, work, raw, p = mini_dataset
    prep.f0_shard((0, str(work)))
    meta = prep.merge(out, work, raw, p, set())
    assert meta["complete"] is True
    entries = [json.loads(line) for line in (out / "manifest.jsonl").read_text(encoding="utf-8").splitlines()]
    f0 = np.memmap(out / "f0.f16", dtype=np.float16, mode="r")
    assert f0.size == sum(e["n_frames"] for e in entries)
    assert 80 < meta["f0"]["p50"] < 200  # Testsignale: 100-170 Hz
    assert 0.5 < meta["f0"]["voiced_ratio_all"] <= 1.0
    assert prep.verify(out, n_check=3) == []
    assert os.path.exists(out / "meta.json")
