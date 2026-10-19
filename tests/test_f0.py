"""Tests für stimme.audio.f0 (eigener F0-Tracker): Synthetik (Sinus, Obertöne, Glissandi, Rauschen, Stille) und Echtdaten-Smoke."""
from __future__ import annotations

import json
import time

import numpy as np
import pytest

from stimme.audio import f0 as f0mod
from stimme.audio.f0 import extract_f0
from stimme.config import TTS_DATA

SR, HOP = 22050, 256


def harmonic(f0_fn, dur: float, amps=None, amp: float = 0.3):
    """Obertonreihe mit zeitvariabler Grundfrequenz; liefert (Signal, F0 je tts_mel-Frame)."""
    amps = amps if amps is not None else [1.0 / h for h in range(1, 15)]
    n = int(SR * dur)
    t = np.arange(n) / SR
    f = f0_fn(t)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum(a * np.sin((h + 1) * ph) for h, a in enumerate(amps))
    x = (amp * x / np.abs(x).max()).astype(np.float32)
    ref = f[np.minimum(np.arange(n // HOP + 1) * HOP, n - 1)]
    return x, ref


def cents(est: np.ndarray, ref: np.ndarray) -> np.ndarray:
    v = est > 0
    return np.abs(np.log2(est[v] / ref[v])) * 1200.0


def test_frame_count_and_dtype():
    for n in (0, 1, 7, 100, 255, 256, 1000, 22050, 22051):
        f = extract_f0(np.random.default_rng(0).standard_normal(n).astype(np.float32) * 0.1)
        assert f.shape == (n // HOP + 1,) and f.dtype == np.float32 and (f >= 0).all()


@pytest.mark.parametrize("freq", [60, 80, 100, 150, 220, 300, 380])
def test_pure_sine_accuracy(freq):
    t = np.arange(SR) / SR
    f = extract_f0((0.3 * np.sin(2 * np.pi * freq * t)).astype(np.float32))
    inner = f[5:-5]
    assert (inner > 0).mean() > 0.97
    assert np.abs(np.median(inner[inner > 0]) / freq - 1) < 0.005
    assert cents(inner, np.full_like(inner, freq)).max() < 30  # < 30 Cent auch an den Rändern


def test_harmonic_series_and_octave_traps():
    # 1/h-Obertöne; starker zweiter Oberton (Oktav-Falle); fehlende Grundwelle
    for amps, f0 in (([1.0 / h for h in range(1, 21)], 120.0), ([0.3, 1.0, 0.5, 0.3, 0.2, 0.1], 100.0), ([0, 0.6, 1, 0.8, 0.6, 0.5, 0.3], 110.0)):
        x, ref = harmonic(lambda t: 0 * t + f0, 1.0, amps)
        f = extract_f0(x)
        assert (f[3:-3] > 0).mean() > 0.95
        assert np.percentile(cents(f[3:-3], ref[3:-3]), 99) < 30


@pytest.mark.parametrize("lo,hi", [(80.0, 250.0), (300.0, 70.0)])
def test_glissando_tracked_without_octave_jumps(lo, hi):
    x, ref = harmonic(lambda t: lo * (hi / lo) ** (t / 2.0), 2.0)
    f = extract_f0(x)
    assert (f[3:-3] > 0).mean() > 0.95
    assert cents(f[3:-3], ref[3:-3]).max() < 100
    g = f[3:-3]
    v = g > 0
    both = v[1:] & v[:-1]
    assert np.abs(np.log2(g[1:][both] / g[:-1][both])).max() < 0.1  # keine Oktavsprünge (Randframes ausgenommen)


def test_vibrato():
    x, ref = harmonic(lambda t: 140 * 2 ** (0.5 * np.sin(2 * np.pi * 5 * t) / 12), 2.0)
    f = extract_f0(x)
    assert np.median(cents(f[3:-3], ref[3:-3])) < 15


def test_noise_and_silence_are_unvoiced():
    rng = np.random.default_rng(0)
    assert (extract_f0(rng.standard_normal(2 * SR).astype(np.float32) * 0.1) > 0).mean() < 0.03
    assert not extract_f0(np.zeros(SR, np.float32)).any()
    assert not extract_f0((rng.standard_normal(SR) * 1e-6).astype(np.float32)).any()


def test_robust_to_noise_snr10():
    t = np.arange(2 * SR) / SR
    noise_std = np.sqrt(0.5 * 10 ** (-10 / 10))  # SNR 10 dB (Sinus-Leistung 0,5)
    x = np.sin(2 * np.pi * 150 * t) + np.random.default_rng(1).standard_normal(len(t)) * noise_std
    f = extract_f0((0.1 * x).astype(np.float32))
    assert (f[3:-3] > 0).mean() > 0.95
    assert np.median(cents(f[3:-3], np.full_like(f[3:-3], 150.0))) < 25


def test_voiced_bursts_between_noise():
    rng = np.random.default_rng(2)
    segs, mask = [], []
    for k in range(5):
        xv, _ = harmonic(lambda t, k=k: 100 + 15 * k + 0 * t, 0.35)
        segs += [xv * np.hanning(len(xv)) ** 0.5, (rng.standard_normal(int(SR * 0.2)) * 0.003).astype(np.float32)]
    x = np.concatenate(segs)
    f = extract_f0(x)
    runs = int((np.diff(np.concatenate([[0], (f > 0).astype(int)])) == 1).sum())
    assert runs == 5
    assert 0.55 < (f > 0).mean() < 0.75  # erwartet 5*0,35/(5*0,55) = 0,64


def test_input_variants_and_determinism():
    x, _ = harmonic(lambda t: 0 * t + 130, 0.6)
    a = extract_f0(x)
    np.testing.assert_array_equal(a, extract_f0(x))
    np.testing.assert_array_equal(a, extract_f0(x.astype(np.float64)))
    pcm = np.round(x * 32768).astype(np.int16)
    b = extract_f0(pcm)
    assert np.median(np.abs(np.log2(a[a > 0] / b[a > 0]))) < 0.01
    f, s = extract_f0(x, return_strength=True)
    assert f.shape == s.shape and (s[f == 0] == 0).all()
    assert (s[3:-3][f[3:-3] > 0] > 0.5).all()


def test_other_sample_rate():
    t = np.arange(16000) / 16000
    f = extract_f0((0.3 * np.sin(2 * np.pi * 140 * t)).astype(np.float32), sr=16000, hop=160)
    assert f.shape == (16000 // 160 + 1,) and abs(np.median(f[f > 0]) / 140 - 1) < 0.01


@pytest.mark.skipif(not f0mod._HAVE_NUMBA, reason="numba nicht verfügbar")
def test_viterbi_numba_equals_numpy_reference():
    rng = np.random.default_rng(0)
    for K in (5, 30, 80):
        score = rng.uniform(-0.2, 1.0, (60, K))
        unv = rng.uniform(0.2, 0.8, 60)
        tab = 0.02 * np.arange(8)  # Band B = 7 Gitterschritte
        a = f0mod._viterbi_nb(score, unv, tab, 0.14)
        b = f0mod._viterbi_np(score, unv, tab, 0.14)
        # gleiche Gesamtbewertung (bei Gleichständen darf der Pfad abweichen)
        def total(path):
            s = 0.0
            for t, k in enumerate(path):
                s += unv[t] if k == K else score[t, k]
                if t:
                    p = path[t - 1]
                    if p != k:
                        if p == K or k == K:
                            s -= 0.14
                        else:
                            assert abs(p - k) <= 7  # größere Sprünge sind verboten
                            s -= 0.02 * abs(p - k)
            return s

        assert abs(total(a) - total(b)) < 1e-9


def test_speed_single_thread():
    x, _ = harmonic(lambda t: 120 * (1 + 0.2 * np.sin(2 * np.pi * 1.5 * t)), 10.0)
    x = (x + 0.01 * np.random.default_rng(0).standard_normal(len(x))).astype(np.float32)
    extract_f0(x[:SR])  # Aufwärmen (numba-JIT/Cache)
    t0 = time.perf_counter()
    extract_f0(x)
    dt = time.perf_counter() - t0
    assert 10.0 / dt > 20  # gemessen ~150-300x auf einem freien Kern (70-80x bei Last); Schwelle großzügig wegen geteilter CPU


@pytest.mark.skipif(not (TTS_DATA / "meta.json").exists(), reason="aufbereiteter TTS-Datensatz nicht vorhanden")
def test_real_data_smoke():
    entries = []
    with open(TTS_DATA / "manifest.jsonl", encoding="utf-8") as fh:
        for i, line in enumerate(fh):
            if i % 400 == 0:
                entries.append(json.loads(line))
    wav = np.memmap(TTS_DATA / "wav22k.i16", dtype=np.int16, mode="r")
    vals, ratios = [], []
    for e in entries:
        x = np.asarray(wav[e["wav_offset"] : e["wav_offset"] + e["n_samples"]]).astype(np.float32) / 32768.0
        f = extract_f0(x)
        assert f.shape == (e["n_frames"],)
        ratios.append((f > 0).mean())
        vals.append(f[f > 0])
    allv = np.concatenate(vals)
    assert 85 < np.median(allv) < 160  # männlicher Sprecher
    assert 0.40 < np.mean(ratios) < 0.75
    assert allv.min() >= 54 and allv.max() <= 410


def test_numpy_fallback_gives_same_track(monkeypatch):
    x, _ = harmonic(lambda t: 110 * (1 + 0.2 * np.sin(2 * np.pi * 2 * t)), 1.0)
    x = (x + 0.005 * np.random.default_rng(3).standard_normal(len(x))).astype(np.float32)
    a = extract_f0(x)
    monkeypatch.setattr(f0mod, "_HAVE_NUMBA", False)
    b = extract_f0(x)
    assert np.mean(np.isclose(a, b, rtol=1e-4)) > 0.98
