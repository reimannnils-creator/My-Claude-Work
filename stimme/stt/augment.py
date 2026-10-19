"""Merkmals-Augmentierung für STT (reines NumPy, läuft im Daten-Thread, GIL-freundlich).

* SpecAugment: Frequenz- und Zeitmasken (Füllwert 0 = Mittelwert nach Normalisierung).
* Tempo-Perturbation auf Merkmalsebene (lineare Interpolation der Zeitachse): billig, ohne Pitch-Änderung.
``strength`` (0..1) skaliert Anzahl und Breite der Masken -> sanfter Start im Unteranpassungs-Regime.
"""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np


@dataclass
class AugmentConfig:
    freq_masks: int = 2
    freq_width: int = 10         # max. Breite je Frequenzmaske (Mel-Bänder)
    time_masks: int = 2
    time_width: int = 40         # max. Breite je Zeitmaske (Frames à 10 ms)
    time_max_frac: float = 0.15  # Zeitmasken zusammen höchstens dieser Anteil der Äußerung
    strength: float = 1.0        # wird vom Trainer extern gerampt (0..1)
    tempo_prob: float = 0.0
    tempo_range: tuple[float, float] = (0.9, 1.1)

    @classmethod
    def from_dict(cls, d: dict | None) -> "AugmentConfig":
        d = dict(d or {})
        d.pop("strength_start", None)
        d.pop("ramp", None)
        if "tempo_range" in d:
            d["tempo_range"] = tuple(d["tempo_range"])
        return cls(**{k: v for k, v in d.items() if k in cls.__dataclass_fields__})


def spec_augment(x: np.ndarray, rng: np.random.Generator, cfg: AugmentConfig) -> np.ndarray:
    """Maskiert ``x`` [T, F] in place und gibt es zurück."""
    s = max(0.0, min(1.0, cfg.strength))
    if s <= 0.0:
        return x
    T, F = x.shape
    fw = max(1, int(round(cfg.freq_width * s)))
    for _ in range(int(round(cfg.freq_masks * s))):
        w = int(rng.integers(0, fw + 1))
        if w:
            f0 = int(rng.integers(0, max(1, F - w)))
            x[:, f0:f0 + w] = 0.0
    n_t = int(round(cfg.time_masks * s))
    if n_t:
        budget = int(cfg.time_max_frac * T)
        tw = max(1, min(int(round(cfg.time_width * s)), budget // max(1, n_t)))
        for _ in range(n_t):
            w = int(rng.integers(0, tw + 1))
            if w and T > w:
                t0 = int(rng.integers(0, T - w))
                x[t0:t0 + w, :] = 0.0
    return x


def tempo_stretch(x: np.ndarray, factor: float) -> np.ndarray:
    """Zeitachse um ``factor`` strecken (factor>1 = schneller, kürzer); lineare Interpolation."""
    T = x.shape[0]
    n = max(2, int(round(T / factor)))
    pos = np.linspace(0.0, T - 1, n, dtype=np.float32)
    i0 = np.floor(pos).astype(np.int64)
    i1 = np.minimum(i0 + 1, T - 1)
    w = (pos - i0)[:, None]
    return x[i0] * (1.0 - w) + x[i1] * w


def maybe_tempo(x: np.ndarray, rng: np.random.Generator, cfg: AugmentConfig) -> np.ndarray:
    if cfg.tempo_prob > 0.0 and rng.random() < cfg.tempo_prob * max(cfg.strength, 0.0):
        lo, hi = cfg.tempo_range
        return tempo_stretch(x, float(rng.uniform(lo, hi))).astype(np.float32, copy=False)
    return x
