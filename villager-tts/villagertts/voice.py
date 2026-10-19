"""Voice presets: the knobs that make a voice sound like *this* creature.

All numbers are acoustic quantities, not magic factors, so they can be tuned
by ear without touching the synthesis code.
"""

from __future__ import annotations

from dataclasses import dataclass, field, replace


@dataclass(frozen=True)
class Voice:
    name: str = "villager"

    # --- pitch -----------------------------------------------------------
    base_f0: float = 168.0      # Hz, centre of the speaking register
    melody: float = 1.0         # scales random "mumble melody" and accents
    # --- vocal tract -----------------------------------------------------
    tract: float = 1.0          # formant scale (<1 = bigger head, >1 = smaller)
    nasality: float = 0.72      # 0..1 nasal coupling during vowels
    hum: float = 0.55           # 0..1 blend of vowel formants towards the hum shape
    brightness: float = 1.0     # scales the spectral-tilt cutoff
    # --- voice quality ---------------------------------------------------
    breathiness: float = 0.18   # 0..1 aspiration noise during voicing
    growl: float = 0.10         # 0..1 base roughness (amplitude modulation)
    creak: float = 0.10         # 0..1 base vocal fry
    jitter: float = 0.012       # relative period perturbation
    shimmer: float = 0.06       # relative amplitude perturbation
    open_quotient: float = 0.62  # glottal open phase, lower = pressed
    # --- speech behaviour ------------------------------------------------
    speed: float = 1.0          # speaking-rate multiplier
    articulation: float = 0.35  # 0 = pure humming, 1 = consonants clearly audible
    coda_hum: float = 0.55      # chance that a syllable ends in a nasal "mm"
    chorus: float = 0.0         # 0..1 detuned double (thickens the voice)

    def with_(self, **kw) -> "Voice":
        return replace(self, **kw)


VILLAGER = Voice()

VOICES: dict[str, Voice] = {
    "villager": VILLAGER,
    # smaller head, higher voice, more wobble
    "baby": VILLAGER.with_(name="baby", base_f0=290.0, tract=1.22, melody=1.5,
                           nasality=0.6, speed=1.12, growl=0.0, creak=0.0,
                           jitter=0.018, brightness=1.15),
    "zombie": VILLAGER.with_(name="zombie", base_f0=108.0, tract=0.92, melody=0.6,
                             nasality=0.55, hum=0.7, breathiness=0.38, growl=0.55,
                             creak=0.45, jitter=0.03, shimmer=0.12, speed=0.78,
                             coda_hum=0.3, brightness=0.8),
    "trader": VILLAGER.with_(name="trader", base_f0=186.0, melody=1.45, speed=1.05,
                             nasality=0.8, articulation=0.42, chorus=0.12),
    "elder": VILLAGER.with_(name="elder", base_f0=132.0, tract=0.96, melody=0.8,
                            creak=0.4, growl=0.2, breathiness=0.3, speed=0.88),
    "nitwit": VILLAGER.with_(name="nitwit", base_f0=150.0, melody=0.45, nasality=0.85,
                             hum=0.8, growl=0.3, creak=0.2, speed=0.82,
                             articulation=0.15, coda_hum=0.8),
    # same character, pitch alternatives for A/B comparison by ear
    "tief": VILLAGER.with_(name="tief", base_f0=128.0, tract=0.97),
    "hoch": VILLAGER.with_(name="hoch", base_f0=215.0, tract=1.06),
}


def get_voice(name_or_voice: "str | Voice") -> Voice:
    if isinstance(name_or_voice, Voice):
        return name_or_voice
    try:
        return VOICES[name_or_voice]
    except KeyError:
        raise ValueError(
            f"Unbekannte Stimme {name_or_voice!r}. Verfügbar: {', '.join(sorted(VOICES))}"
        ) from None
