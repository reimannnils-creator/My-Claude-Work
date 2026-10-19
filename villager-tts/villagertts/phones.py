"""Static phonetic data: vowel formants and consonant gesture classes.

Formants are adult-male reference values in Hz; the voice's ``tract`` factor
rescales them at render time.
"""

from __future__ import annotations

from dataclasses import dataclass

# vowel symbol -> (F1, F2, F3, F4)
VOWELS: dict[str, tuple[float, float, float, float]] = {
    "a": (740.0, 1150.0, 2500.0, 3400.0),
    "e": (450.0, 2000.0, 2650.0, 3500.0),
    "E": (600.0, 1750.0, 2550.0, 3450.0),     # open e / ä
    "i": (290.0, 2250.0, 3050.0, 3700.0),
    "o": (440.0, 800.0, 2500.0, 3400.0),
    "O": (600.0, 950.0, 2500.0, 3400.0),      # open o
    "u": (310.0, 780.0, 2300.0, 3300.0),
    "y": (290.0, 1750.0, 2150.0, 3300.0),     # ü
    "Q": (420.0, 1450.0, 2250.0, 3300.0),     # ö
    "@": (500.0, 1450.0, 2550.0, 3400.0),     # schwa
}

# The villager's one resting vowel, an open, slightly pinched "uh" (fitted to the
# original sounds: median F1-F4 over all voiced frames).
HUM_SHAPE = (805.0, 1617.0, 2488.0, 3368.0)
# Mouth closed ("mm"): the sound leaves through the nose.
MURMUR_SHAPE = (250.0, 1000.0, 2300.0, 3300.0)


def vowel_formants(v: str, hum: float, shape=None) -> tuple[float, float, float, float]:
    """Formants of vowel ``v`` blended towards the voice's resting vowel (``shape``)."""
    base = VOWELS.get(v, VOWELS["@"])
    shape = shape or HUM_SHAPE
    return tuple((1.0 - hum) * b + hum * h for b, h in zip(base, shape))  # type: ignore[return-value]


@dataclass(frozen=True)
class Gesture:
    dur: float                 # seconds
    kind: str                  # see gestures.py
    noise: float = 0.0         # frication / burst level
    center: float = 0.0        # noise centre frequency, Hz
    closure: float = 0.0       # 0..1 oral closure
    voiced: float = 0.0        # residual voicing during the gesture


ONSETS: dict[str, Gesture] = {
    "":    Gesture(0.0, "none"),
    "h":   Gesture(0.050, "breath", noise=0.85),
    "hr":  Gesture(0.075, "growl_breath", noise=0.55),
    "m":   Gesture(0.060, "nasal", closure=1.0, voiced=0.5),
    "n":   Gesture(0.050, "nasal", closure=0.85, voiced=0.5),
    "pb":  Gesture(0.048, "stop", noise=0.55, center=1100.0, closure=0.4, voiced=0.12),
    "td":  Gesture(0.044, "stop", noise=0.6, center=4200.0, closure=0.3, voiced=0.12),
    "kg":  Gesture(0.050, "stop", noise=0.6, center=2100.0, closure=0.35, voiced=0.12),
    "s":   Gesture(0.070, "fric", noise=0.95, center=6200.0),
    "sh":  Gesture(0.075, "fric", noise=2.3, center=3300.0),
    "f":   Gesture(0.060, "fric", noise=0.6, center=5200.0),
    "ch":  Gesture(0.065, "fric", noise=2.9, center=2300.0),
    "r":   Gesture(0.055, "rhotic"),
    "l":   Gesture(0.045, "lateral"),
    "j":   Gesture(0.040, "glide"),
    "w":   Gesture(0.040, "glide"),
}

CODAS: dict[str, Gesture] = {
    "":    Gesture(0.035, "release"),
    "m":   Gesture(0.080, "nasal", closure=1.0, voiced=0.8),
    "n":   Gesture(0.070, "nasal", closure=0.85, voiced=0.8),
    "stop": Gesture(0.050, "stop", noise=0.5, center=2200.0),
    "s":   Gesture(0.080, "fric", noise=0.9, center=6200.0),
    "sh":  Gesture(0.085, "fric", noise=2.2, center=3300.0),
    "f":   Gesture(0.070, "fric", noise=0.55, center=5200.0),
    "ch":  Gesture(0.080, "fric", noise=2.8, center=2300.0),
    "h":   Gesture(0.070, "breath", noise=0.7),
    "r":   Gesture(0.070, "rhotic"),
    "l":   Gesture(0.045, "lateral"),
}
