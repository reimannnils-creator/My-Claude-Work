"""Voice presets: the knobs that make a voice sound like *this* creature.

All numbers are acoustic quantities, not magic factors, so they can be tuned
by ear without touching the synthesis code.
"""

from __future__ import annotations

import dataclasses
import json
import os
from dataclasses import dataclass, replace


@dataclass(frozen=True)
class Voice:
    name: str = "villager"

    # --- pitch -----------------------------------------------------------
    base_f0: float = 102.0       # Hz, resting pitch (measured on the original sounds: ~95-110 Hz)
    melody: float = 1.0          # scales random "mumble melody" and accents
    # --- vocal tract -----------------------------------------------------
    tract: float = 1.0           # formant scale (<1 = bigger head, >1 = smaller)
    nasality: float = 0.017      # 0..1 nasal coupling during vowels
    hum: float = 0.8             # 0..1 blend of vowel formants towards the villager shape
    brightness: float = 4.99     # scales the spectral-tilt cutoff
    bw1: float = 206.0           # formant bandwidths in Hz (before nasal widening)
    bw2: float = 284.0
    bw3: float = 280.0
    bw4: float = 220.0
    f5: float = 3500.0           # fixed upper formant, Hz
    bw5: float = 300.0
    shape: tuple | None = None   # (F1..F4) of the resting vowel; None = the villager's
    # --- voice quality ---------------------------------------------------
    breathiness: float = 0.144   # aspiration noise during voicing
    growl: float = 0.0           # 0..1 base roughness (amplitude modulation)
    growl_rate: float = 38.0     # Hz, pulse rate of the growl
    creak: float = 0.0           # 0..1 base vocal fry
    jitter: float = 0.02         # relative period perturbation
    shimmer: float = 0.10        # relative amplitude perturbation
    open_quotient: float = 0.937 # glottal open phase, lower = pressed, ~1 = very breathy
    floor: float = 0.256         # broadband noise floor while speaking (0 = clean)
    h1: float = 0.726            # extra pure tone at f0 ("chest boom"), relative level
    source_hp: float = 4.13      # 6th-order high-pass on the pulse source, x base_f0 (0 = off)
    # --- speech behaviour ------------------------------------------------
    speed: float = 1.0           # speaking-rate multiplier
    articulation: float = 0.35   # 0 = pure humming, 1 = consonants clearly audible
    coda_hum: float = 0.0        # chance that a syllable ends in a nasal "mm"
    chorus: float = 0.0          # 0..1 detuned double (thickens the voice)

    def with_(self, **kw) -> "Voice":
        return replace(self, **kw)

    # -- persistence (voices fitted with ``villagertts.calibrate`` are stored as JSON) ----------
    def to_dict(self) -> dict:
        d = dataclasses.asdict(self)
        if d["shape"] is not None:
            d["shape"] = list(d["shape"])
        return d

    @classmethod
    def from_dict(cls, d: dict) -> "Voice":
        known = {f.name for f in dataclasses.fields(cls)}
        extra = set(d) - known
        if extra:
            raise ValueError(f"Unbekannte Stimmenfelder: {', '.join(sorted(extra))}")
        d = dict(d)
        if d.get("shape") is not None:
            d["shape"] = tuple(d["shape"])
        return cls(**d)

    def save(self, path: str) -> None:
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(self.to_dict(), fh, indent=2, ensure_ascii=False)

    @classmethod
    def load(cls, path: str) -> "Voice":
        with open(path, encoding="utf-8") as fh:
            return cls.from_dict(json.load(fh))


VILLAGER = Voice()

# The game plays baby sounds 1.5x faster/higher: pitch, formants and tempo all scale together.
_BABY = 1.5

VOICES: dict[str, Voice] = {
    "villager": VILLAGER,
    "baby": VILLAGER.with_(name="baby", base_f0=VILLAGER.base_f0 * _BABY, tract=_BABY,
                           speed=_BABY, brightness=VILLAGER.brightness * _BABY,
                           growl_rate=VILLAGER.growl_rate * _BABY),
    # Zombie villager (fitted to the original groans): ~60 Hz rumble, very noisy, long sounds
    "zombie": VILLAGER.with_(name="zombie", base_f0=79, shape=(613, 1460, 2554, 3365),
                             hum=0.9, bw1=529, bw2=621, bw3=299, bw4=223, f5=3502,
                             bw5=304, open_quotient=0.850, breathiness=1.13, floor=0.151,
                             brightness=3.05, nasality=0.0, h1=0.312, source_hp=2.07, growl=0.55,
                             growl_rate=28.0, creak=0.6, jitter=0.05, shimmer=0.2, melody=0.7,
                             speed=0.6, articulation=0.2),
    # same character, different size/mood
    "trader": VILLAGER.with_(name="trader", base_f0=110.0, melody=1.35, speed=1.05,
                             articulation=0.42, chorus=0.12),
    "elder": VILLAGER.with_(name="elder", base_f0=84.0, tract=0.96, melody=0.8, creak=0.4,
                            growl=0.2, speed=0.88),
    "nitwit": VILLAGER.with_(name="nitwit", base_f0=90.0, melody=0.45, growl=0.3, creak=0.2,
                             speed=0.82, articulation=0.15),
    # pitch alternatives for A/B comparison by ear
    "tief": VILLAGER.with_(name="tief", base_f0=80.0, tract=0.97),
    "hoch": VILLAGER.with_(name="hoch", base_f0=125.0, tract=1.04),
}
VOICES["zombie-baby"] = VOICES["zombie"].with_(
    name="zombie-baby", base_f0=VOICES["zombie"].base_f0 * _BABY, tract=_BABY, speed=0.6 * _BABY,
    brightness=VOICES["zombie"].brightness * _BABY,
    growl_rate=VOICES["zombie"].growl_rate * _BABY)


def get_voice(name_or_voice: "str | Voice") -> Voice:
    if isinstance(name_or_voice, Voice):
        return name_or_voice
    if str(name_or_voice).lower().endswith(".json") and os.path.exists(name_or_voice):
        return Voice.load(name_or_voice)
    try:
        return VOICES[name_or_voice]
    except KeyError:
        raise ValueError(
            f"Unbekannte Stimme {name_or_voice!r}. Verfügbar: {', '.join(sorted(VOICES))}"
        ) from None
