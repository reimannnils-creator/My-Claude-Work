"""The villager's non-verbal repertoire: "hmm", "hm-hm!", "hrrh", "hoh!", ...

Each event is a short list of ``Unit`` objects with hand-shaped pitch contours
(semitones relative to the voice's base pitch).
"""

from __future__ import annotations

from .units import Unit
from .util import hash01, hash_pm


def _hum(contour, dur, onset="h", v1="@", v2=None, **kw):
    return Unit(onset=onset, v1=v1, v2=v2, coda="", dur=dur, contour=contour,
                hum_coda=True, **kw)


def event_units(name: str, variant: int = 0, seed: int = 0) -> list[Unit]:
    """Return the units for event ``name``; ``variant`` picks one of several takes."""
    h = lambda tag: hash_pm(name, variant, seed, tag)           # noqa: E731
    stretch = 1.0 + 0.07 * h("dur")
    lift = 0.9 * h("pitch")
    v = variant % 3

    if name == "ambient":                                      # idle mumbling: "hmm" / "hrm" / "huh-hm"
        if v == 0:
            units = [_hum([(0, 0.0), (0.22, 2.6), (0.55, 1.4), (1, -1.8)], 0.36 * stretch,
                          v1="@", tag="hmm")]
        elif v == 1:
            units = [Unit(onset="hr", v1="@", v2="u", coda="", dur=0.32 * stretch, hum_coda=True,
                          contour=[(0, -1.0), (0.35, 1.6), (0.7, 0.2), (1, -3.2)], growl=0.28,
                          tag="hrm")]
        else:
            units = [Unit(onset="h", v1="u", coda="", dur=0.11 * stretch,
                          contour=[(0, -0.5), (0.5, 1.8), (1, 0.6)], energy=0.85, tag="huh"),
                     _hum([(0, 1.2), (0.3, 3.0), (0.7, 2.2), (1, -0.8)], 0.30 * stretch,
                          energy=0.95, tag="hm")]
        units[-1].final = True
    elif name == "yes":                                        # "mm-HM!" rising, bright
        units = [Unit(onset="h", v1="@", coda="m", dur=0.11 * stretch, energy=0.85,
                      contour=[(0, 0.8), (0.6, 2.8), (1, 2.4)], tag="mm"),
                 _hum([(0, 3.2), (0.4, 5.8), (1, 6.4)], 0.2 * stretch, v1="E", energy=1.1,
                      tag="HM")]
        units[0].gap_after = 0.035
    elif name == "no":                                         # "hrrrh" low, falling, grunty
        units = [Unit(onset="hr", v1="@", v2="u", coda="stop", dur=0.30 * stretch,
                      contour=[(0, 0.0), (0.25, 0.8), (1, -6.0)], growl=0.48, creak=0.4,
                      energy=1.1, nasal=0.45, final=True, tag="hrrh")]
    elif name == "hurt":                                       # "HOH!" short and sharp
        units = [Unit(onset="h", v1="O", v2="a" if v != 1 else "o", coda="", dur=0.14 * stretch,
                      contour=[(0, 4.5), (0.25, 7.2), (1, 0.6)], energy=1.35, growl=0.25,
                      nasal=0.3, creak=0.2, final=True, tag="hoh")]
    elif name == "death":                                      # long, falling "hrrraaah..."
        units = [Unit(onset="hr", v1="a", v2="u", coda="", dur=0.62 * stretch,
                      contour=[(0, 3.0), (0.15, 4.2), (0.6, -3.0), (1, -11.0)], energy=1.25,
                      growl=0.55, creak=0.55, nasal=0.4, final=True, hum_coda=False, tag="hrraah")]
    elif name == "trade":                                      # haggling: "hm-hm?"
        units = [_hum([(0, 0.0), (0.4, 1.6), (1, -0.8)], 0.17 * stretch, energy=0.9, tag="hm"),
                 _hum([(0, 0.6), (0.5, 2.6), (1, 6.0)], 0.22 * stretch, v1="E", energy=1.0,
                      tag="hm?")]
        units[0].gap_after = 0.05
    elif name == "celebrate":                                  # happy "hee-hee-hmm!"
        units = [Unit(onset="h", v1="i", coda="", dur=0.10 * stretch,
                      contour=[(0, 2.0), (0.5, 5.0), (1, 4.0)], energy=0.95, tag="hee"),
                 Unit(onset="h", v1="i", coda="", dur=0.11 * stretch,
                      contour=[(0, 3.6), (0.5, 7.0), (1, 5.2)], energy=1.05, tag="hee"),
                 _hum([(0, 6.0), (0.35, 6.8), (1, 1.5)], 0.30 * stretch, energy=1.1,
                      tag="hmm!")]
        units[0].gap_after = 0.045
        units[1].gap_after = 0.045
        units[-1].final = True
    else:
        raise ValueError(f"Unbekanntes Ereignis {name!r}")

    # small per-take pitch drift keeps repeated events from sounding copied
    for u in units:
        u.contour = [(f, p + lift) for f, p in u.contour]
    return units


EVENT_LIST = ["ambient", "yes", "no", "hurt", "death", "trade", "celebrate"]
