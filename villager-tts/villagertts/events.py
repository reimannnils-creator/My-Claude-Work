"""The villager's non-verbal repertoire: idle mumbling, yes, no, hurt, death, haggling.

The shapes below were derived from measurements of the original game sounds
(f0 contour, duration, amplitude envelope, noisiness) - nothing is played back
from samples, every take is synthesized. Pitch is in semitones relative to the
voice's base pitch (the villager rests at ~100 Hz, so +12 st is ~200 Hz).
"""

from __future__ import annotations

import json
import os

from .units import Unit
from .util import hash_pm

FIT_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "event_fit.json")
_FIT: dict | None = None


def load_fit() -> dict:
    """Per-take refinements found by ``tools/fit_events.py`` (log-mel match to the originals)."""
    global _FIT
    if _FIT is None:
        try:
            with open(FIT_FILE, encoding="utf-8") as fh:
                _FIT = json.load(fh)
        except (OSError, ValueError):
            _FIT = {}
    return _FIT


def apply_overrides(units: list[Unit], ov: list[dict]) -> None:
    """Apply one override dict per unit (see ``tools/fit_events.py`` for the meaning of the keys)."""
    for u, o in zip(units, ov):
        if "dur" in o:
            u.dur *= o["dur"]
        if "gap" in o:
            u.gap_after = o["gap"]
        if "onset_dur" in o:
            u.onset_dur = o["onset_dur"]
        if "pitch" in o or "glide" in o:
            last = u.contour[-1][1]
            g = o.get("glide", 1.0)
            u.contour = [(f, last + g * (p - last) + o.get("pitch", 0.0)) for f, p in u.contour]
        if "energy" in o:
            u.energy *= o["energy"]
        for k in ("voicing", "breath", "growl", "creak"):
            if k in o:
                setattr(u, k, o[k])
        if "grit" in o:
            u.grit *= o["grit"]


def _u(contour, dur, onset="h", v1="@", v2=None, coda="", **kw) -> Unit:
    return Unit(onset=onset, v1=v1, v2=v2, coda=coda, dur=dur, contour=contour, **kw)


def event_units(name: str, variant: int = 0, seed: int = 0, overrides: list | None = None) -> list[Unit]:
    """Return the units for event ``name``; ``variant`` picks one of several takes.

    ``overrides`` replaces the stored per-take refinements (used by the fitting tool).
    """
    n_var = VARIANTS.get(name)
    if n_var is None:
        raise ValueError(f"Unbekanntes Ereignis {name!r}")
    v = variant % n_var
    h = lambda tag: hash_pm(name, variant, seed, tag)           # noqa: E731
    stretch = 1.0 + 0.06 * h("dur")
    lift = 0.7 * h("pitch")

    if name == "ambient":
        if v == 0:      # one long "uuuh": falls from ~190 Hz to rest, then settles
            units = [_u([(0, 11.5), (0.2, 7.5), (0.4, 3.0), (0.6, 1.3), (0.85, 1.0), (1, -0.6)],
                        0.32 * stretch, creak=0.3, final=True, tag="uh")]
        elif v == 1:    # breathy "huh" lead-in, then a long fall to a very low rest
            units = [_u([(0, 12.0), (0.15, 8.5), (0.35, 2.5), (0.5, -0.3), (1, -1.0)],
                        0.50 * stretch, breath=0.5, creak=0.3, final=True, tag="huh")]
            units[0].onset_dur = 0.12
        else:           # short high "uh", pause, low "uh-" with a growly tail
            units = [_u([(0, 12.7), (1, 10.9)], 0.05 * stretch, energy=0.9, tag="uh"),
                     _u([(0, 0.6), (1, -1.4)], 0.06 * stretch, onset="", energy=0.8, growl=0.5,
                        creak=0.4, final=True, tag="uh")]
            units[0].gap_after = 0.04
    elif name == "yes":
        if v == 0:      # high falling "UH", low "uh"
            units = [_u([(0, 15.5), (1, 12.1)], 0.11 * stretch, energy=1.0, tag="UH"),
                     _u([(0, 1.5), (0.5, -0.7), (1, 2.5)], 0.10 * stretch, onset="", energy=0.8,
                        creak=0.3, final=True, tag="uh")]
            units[0].gap_after = 0.14
        elif v == 1:    # low "uh", high arch "HUH", low fall
            units = [_u([(0, 1.5), (1, 1.0)], 0.18 * stretch, onset="", energy=0.75, tag="uh"),
                     _u([(0, 12.4), (0.4, 15.7), (1, 11.8)], 0.17 * stretch, energy=1.0, tag="HUH"),
                     _u([(0, 0.8), (1, -1.6)], 0.14 * stretch, onset="", energy=0.8, creak=0.4,
                        final=True, tag="uh")]
            units[0].gap_after = 0.02
            units[1].gap_after = 0.08
        else:           # short, low, a bit breathy
            units = [_u([(0, 1.5), (1, 0.6)], 0.05 * stretch, energy=0.9, breath=0.4, tag="uh"),
                     _u([(0, 3.0), (1, -0.5)], 0.04 * stretch, onset="", energy=0.7, final=True,
                        tag="uh")]
            units[0].gap_after = 0.02
    elif name == "no":
        if v == 0:      # grunt falling from ~160 Hz to ~88 Hz, creaky tail
            units = [_u([(0, 7.0), (0.08, 6.5), (0.25, 1.5), (0.55, -0.5), (1, -2.4)],
                        0.26 * stretch, energy=1.0, growl=0.25, creak=0.5, final=True, tag="hrrh")]
        elif v == 1:    # flat rough "oh"
            units = [_u([(0, 1.4), (0.5, 0.6), (1, 0.0)], 0.20 * stretch, onset="", energy=1.0,
                        growl=0.5, creak=0.5, breath=0.8, voicing=0.7, final=True, tag="oh")]
        else:           # breathy lead-in then falling grunt
            units = [_u([(0, 5.5), (0.4, 1.2), (1, -2.0)], 0.20 * stretch, breath=0.8, energy=1.0,
                        growl=0.3, creak=0.5, final=True, tag="hnnh")]
            units[0].onset_dur = 0.14
    elif name == "hurt":
        shapes = [[(0, 11.0), (1, 9.7)], [(0, 14.0), (0.5, 14.2), (1, 13.7)],
                  [(0, 15.9), (1, 14.2)], [(0, 14.7), (1, 13.4)]]
        units = [_u(shapes[v], 0.06 * stretch, v1="O", v2="@", energy=1.35, growl=0.2,
                    breath=0.5, final=True, tag="hoh")]
        units[0].onset_dur = 0.04
    elif name == "death":                                      # shrieky breath, falling groan
        units = [_u([(0, 17.0), (0.3, 14.0), (1, 4.0)], 0.12 * stretch, v1="a", v2="@",
                    energy=1.25, growl=0.5, breath=1.6, voicing=0.35, creak=0.4, tag="aaah"),
                 _u([(0, 3.0), (1, -3.0)], 0.06 * stretch, onset="", energy=0.45, growl=0.6,
                    creak=0.8, final=True, tag="uhh")]
        units[0].onset_dur = 0.07
    elif name == "trade":                                      # haggling: short rising "huh?"
        shapes = [[(0, 8.7), (0.3, 9.0), (1, 15.2)], [(0, 2.4), (1, 6.5)], [(0, -0.7), (1, -1.9)]]
        units = [_u(shapes[v], 0.12 * stretch, energy=0.95, final=True, tag="huh?",
                    breath=0.8 if v == 0 else 0.3, voicing=0.65 if v == 0 else 0.9)]
    elif name == "celebrate":                                  # two bright "yes" takes in a row
        a = event_units("yes", 0 if v == 0 else 1, seed)
        b = event_units("yes", 1 if v == 0 else 0, seed + 1)
        for u in a + b:
            u.contour = [(f, p + 1.5) for f, p in u.contour]
            u.final = False
        a[-1].gap_after = 0.12
        units = a + b
        units[-1].final = True
    else:                                                      # pragma: no cover
        raise ValueError(f"Unbekanntes Ereignis {name!r}")

    ov = overrides if overrides is not None else load_fit().get(f"{name}:{v}")
    if ov:
        apply_overrides(units, ov)
    grit = GRIT.get(name, 1.0)
    for u in units:
        u.contour = [(f, p + lift) for f, p in u.contour]
        u.grit *= grit
    return units


# broadband noise floor per event, relative to the idle sounds (measured on the originals)
GRIT = {"yes": 0.9, "no": 0.4, "hurt": 3.0, "trade": 0.2, "death": 3.0}
VARIANTS = {"ambient": 3, "yes": 3, "no": 3, "hurt": 4, "death": 1, "trade": 3, "celebrate": 2}
EVENT_LIST = ["ambient", "yes", "no", "hurt", "death", "trade", "celebrate"]
