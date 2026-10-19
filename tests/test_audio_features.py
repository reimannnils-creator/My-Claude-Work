"""Tests für stimme.audio.features: tts_mel (Form, Zahlenwerte gegen Referenzrechnung), Griffin-Lim-Rundlauf."""
from __future__ import annotations

import time

import numpy as np
import pytest
import torch

from stimme.audio import features as feat
from stimme.config import TTS

torch.set_num_threads(1)
SR, HOP = TTS.sr, TTS.hop


def _voiced(dur: float = 1.5, f0: float = 120.0, seed: int = 0) -> np.ndarray:
    rng = np.random.default_rng(seed)
    t = np.arange(int(SR * dur)) / SR
    f = f0 * (1 + 0.15 * np.sin(2 * np.pi * 2 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum(np.sin(h * ph) / h for h in range(1, 40))
    x = 0.3 * x / np.abs(x).max() * (0.6 + 0.4 * np.sin(2 * np.pi * 3 * t) ** 2)
    return (x + 0.003 * rng.standard_normal(len(t))).astype(np.float32)


# --------------------------------------------------------------------------------------------------
# Mel: Form, Frames, Typen
# --------------------------------------------------------------------------------------------------
@pytest.mark.parametrize("n", [0, 1, 2, 100, 511, 512, 513, 1024, 5000, 22050])
def test_tts_mel_shape_and_frames(n):
    m = feat.tts_mel(np.random.default_rng(0).standard_normal(n).astype(np.float32) * 0.1)
    assert m.shape == (n // HOP + 1, 80) and m.dtype == torch.float32
    assert torch.isfinite(m).all()


def test_tts_mel_floor_and_silence():
    m = feat.tts_mel(np.zeros(4000, np.float32))
    assert torch.allclose(m, torch.full_like(m, np.log(1e-5)))


def test_tts_mel_input_types_agree():
    x = _voiced(0.5)
    a = feat.tts_mel(x)
    b = feat.tts_mel(torch.from_numpy(x))
    assert torch.equal(a, b)
    pcm = (np.clip(x, -1, 1) * 32768).astype(np.int16)
    c = feat.tts_mel(pcm)
    assert torch.allclose(c, feat.tts_mel(pcm.astype(np.float32) / 32768.0))
    batch = feat.tts_mel_batch(torch.from_numpy(np.stack([x, x[::-1].copy()])))
    assert batch.shape == (2, len(x) // HOP + 1, 80)
    assert torch.allclose(batch[0], a, atol=1e-5)
    assert torch.allclose(batch[1], feat.tts_mel(x[::-1].copy()), atol=1e-5)
    assert feat.tts_mel_batch([x, x]).shape[0] == 2


def test_tts_mel_is_differentiable():
    x = torch.from_numpy(_voiced(0.3)).requires_grad_(True)
    feat.tts_mel(x).mean().backward()
    assert x.grad is not None and torch.isfinite(x.grad).all() and x.grad.abs().sum() > 0


def test_tts_mel_energy_consistent():
    x = _voiced(0.6)
    mel, en = feat.tts_mel_energy(x)
    mag = feat.tts_stft_mag(x)
    assert torch.equal(mel, feat.tts_mel(x))
    assert en.shape == (mel.shape[0],)
    assert torch.allclose(en, mag.pow(2).sum(-1).sqrt(), rtol=1e-5)


# --------------------------------------------------------------------------------------------------
# Mel: Zahlenwerte gegen einfache Referenzrechnung (explizite Schleifen, unabhängige Filterformeln)
# --------------------------------------------------------------------------------------------------
def _slaney_hz(m):
    f_sp = 200.0 / 3
    return m * f_sp if m < 15.0 else 1000.0 * np.exp(np.log(6.4) / 27.0 * (m - 15.0))


def _slaney_mel(f):
    f_sp = 200.0 / 3
    return f / f_sp if f < 1000.0 else 15.0 + 27.0 * np.log(f / 1000.0) / np.log(6.4)


def _reference_logmel(x: np.ndarray) -> np.ndarray:
    n_fft, hop, n_mels = 1024, 256, 80
    edges = [_slaney_hz(_slaney_mel(0.0) + i * (_slaney_mel(11025.0) - _slaney_mel(0.0)) / (n_mels + 1)) for i in range(n_mels + 2)]
    freqs = [k * SR / n_fft for k in range(n_fft // 2 + 1)]
    fb = np.zeros((n_mels, n_fft // 2 + 1))
    for i in range(n_mels):
        lo, ce, hi = edges[i], edges[i + 1], edges[i + 2]
        for k, f in enumerate(freqs):
            if lo < f <= ce:
                fb[i, k] = (f - lo) / (ce - lo)
            elif ce < f < hi:
                fb[i, k] = (hi - f) / (hi - ce)
        fb[i] *= 2.0 / (hi - lo)
    xp = np.pad(x.astype(np.float64), (n_fft // 2, n_fft // 2), mode="reflect")
    window = np.array([0.5 - 0.5 * np.cos(2 * np.pi * n / n_fft) for n in range(n_fft)])
    out = []
    for t in range(len(x) // hop + 1):
        spec = np.fft.rfft(xp[t * hop : t * hop + n_fft] * window)
        mag = np.sqrt(spec.real**2 + spec.imag**2 + 1e-9)
        out.append(np.log(np.maximum(fb @ mag, 1e-5)))
    return np.array(out)


def test_tts_mel_matches_reference_computation():
    x = _voiced(0.4, seed=3)
    ref = _reference_logmel(x)
    got = feat.tts_mel(x).numpy()
    assert got.shape == ref.shape
    assert np.abs(got - ref).max() < 5e-4


def test_filterbank_properties():
    fb = feat.mel_filterbank()
    assert fb.shape == (80, 513) and (fb >= 0).all()
    # Slaney-Flächennormierung: Integral über Hz ist 1
    area = fb.sum(1) * (SR / 2 / 512)
    np.testing.assert_allclose(area[10:], 1.0, atol=0.15)
    assert abs(float(feat.hz_to_mel(1000.0)) - 15.0) < 1e-9
    f = np.array([0.0, 100.0, 999.0, 1000.0, 3000.0, 11025.0])
    np.testing.assert_allclose(feat.mel_to_hz(feat.hz_to_mel(f)), f, atol=1e-9)
    # jede Frequenz zwischen den Bändern wird von mindestens einem Filter erfasst (außer DC und Nyquist-Rand)
    assert (fb.sum(0)[1:512] > 0).all()


def test_sine_peaks_in_expected_band():
    t = np.arange(SR) / SR
    for f in (300.0, 1000.0, 4000.0):
        m = feat.tts_mel(0.5 * np.sin(2 * np.pi * f * t).astype(np.float32))
        band = int(m[20:-20].mean(0).argmax())
        edges = feat.mel_to_hz(np.linspace(feat.hz_to_mel(0), feat.hz_to_mel(11025), 82))
        assert edges[band] <= f <= edges[band + 2]


# --------------------------------------------------------------------------------------------------
# Griffin-Lim
# --------------------------------------------------------------------------------------------------
def test_mel_to_linear_nonnegative_and_consistent():
    x = _voiced(0.8)
    m = feat.tts_mel(x)
    lin = feat.mel_to_linear(m)
    assert lin.shape == (m.shape[0], 513) and (lin >= 0).all()
    rec = lin @ torch.from_numpy(feat.mel_filterbank().astype(np.float32)).T
    rel = ((rec - torch.exp(m)).norm() / torch.exp(m).norm()).item()
    assert rel < 0.02


def test_griffin_lim_roundtrip_synthetic():
    x = _voiced(1.5)
    m = feat.tts_mel(x)
    y = feat.griffin_lim(m, n_iter=60)
    assert y.dtype == np.float32 and y.shape == ((m.shape[0] - 1) * HOP,)
    assert np.isfinite(y).all() and np.abs(y).max() < 2.0
    m2 = feat.tts_mel(y)
    assert m2.shape == m.shape
    # Mel-L1 (ln-Einheiten) über alle Frames; reale Äußerungen liegen bei ~0,1, synthetisch großzügig begrenzt
    assert (m - m2).abs().mean().item() < 0.4
    # Energie bleibt erhalten (±15 %)
    ratio = float(np.sqrt(np.mean(y**2)) / np.sqrt(np.mean(x[: len(y)] ** 2)))
    assert 0.85 < ratio < 1.15


def test_griffin_lim_deterministic_and_edge_cases():
    m = feat.tts_mel(_voiced(0.4))
    np.testing.assert_array_equal(feat.griffin_lim(m, n_iter=8), feat.griffin_lim(m, n_iter=8))
    assert feat.griffin_lim(m[:1]).size == 0
    assert feat.griffin_lim(m[:2], n_iter=3).shape == (HOP,)
    assert feat.griffin_lim(torch.full((20, 80), float(np.log(1e-5))), n_iter=3).shape == (19 * HOP,)


def test_griffin_lim_faster_than_realtime_single_thread():
    m = feat.tts_mel(_voiced(2.0))
    feat.griffin_lim(m[:20], n_iter=2)  # Aufwärmen (Caches)
    t0 = time.perf_counter()
    y = feat.griffin_lim(m, n_iter=60)
    dt = time.perf_counter() - t0
    assert len(y) / SR / dt > 1.0  # gemessen ~10x auf einem freien Kern; Schwelle großzügig wegen geteilter CPU


def test_stt_fbank_reexport():
    from stimme.audio.stt_features import stt_fbank as direct

    assert feat.stt_fbank is direct
    assert feat.stt_fbank(np.zeros(16000, np.float32)).shape == (101, 80)
