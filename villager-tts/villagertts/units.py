"""The intermediate representation between text analysis and synthesis."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Unit:
    """One villager "syllable" (or a pause).

    ``contour`` is a list of ``(fraction_of_unit, semitones_re_base_pitch)``
    points; the synthesizer interpolates between them.
    """

    kind: str = "syl"            # "syl" | "pause"
    onset: str = ""              # gesture class, see phones.ONSETS
    v1: str = "@"                # nucleus vowel (start)
    v2: str | None = None        # nucleus vowel (end) for diphthongs / glides
    coda: str = ""               # gesture class, see phones.CODAS
    dur: float = 0.12            # nominal nucleus duration in seconds (before speed)
    contour: list[tuple[float, float]] = field(default_factory=lambda: [(0.0, 0.0), (1.0, 0.0)])
    energy: float = 1.0
    growl: float = 0.0           # extra roughness 0..1
    breath: float = 0.0          # extra breath noise during the vowel (1 = clearly audible hiss)
    grit: float = 1.0            # scales the broadband noise floor (hit/death are grittier, haggle cleaner)
    voicing: float = 1.0         # scales the periodic part (low = whispery / noise-dominated)
    creak: float = 0.0           # extra vocal fry 0..1
    final: bool = False          # last unit of a phrase: slower release
    hum_coda: bool = False       # force a nasal "mm" tail
    pause: float = 0.0           # for kind == "pause": seconds
    gap_after: float = 0.0       # extra silence after this unit, seconds (before speed)
    nasal: float | None = None   # override the voice's vowel nasality
    onset_dur: float | None = None  # override the onset gesture length, seconds
    rate: float = 1.0            # local speed multiplier (on top of the global rate)
    tag: str = ""                # debug label (word / event name)
