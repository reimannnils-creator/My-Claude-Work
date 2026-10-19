"""Control tracks: the time-varying parameters the synthesizer is driven by.

Every channel lives on a fixed frame grid (``FRAME_S`` seconds per frame).
Gestures "paint" linear ramps into channels; unpainted stretches are either
interpolated between painted neighbours ("hold" channels such as formants) or
silent ("zero" channels such as voicing amplitude).
"""

from __future__ import annotations

import numpy as np

FRAME_S = 0.0015

# name -> (kind, smoothing time constant in seconds)
#   hold: NaN gaps are filled by interpolating between painted values
#   zero: NaN gaps are 0
CHANNELS: dict[str, tuple[str, float]] = {
    "pitch": ("hold", 0.014),     # semitones relative to the voice's base f0
    "av": ("zero", 0.005),        # voicing amplitude
    "ah": ("zero", 0.004),        # aspiration (breath through the vocal tract)
    "af": ("zero", 0.002),        # frication (noise at the constriction)
    "ffc": ("hold", 0.004),       # frication centre frequency, Hz
    "f1": ("hold", 0.012),
    "f2": ("hold", 0.014),
    "f3": ("hold", 0.016),
    "f4": ("hold", 0.016),
    "b1": ("hold", 0.012),        # F1 bandwidth, Hz
    "b2": ("hold", 0.014),        # F2 bandwidth, Hz
    "nasal": ("hold", 0.010),     # 0..1 nasal coupling
    "closure": ("hold", 0.008),   # 0..1 oral closure (mouth shut: "m")
    "tilt": ("hold", 0.012),      # spectral-tilt cutoff, Hz
    "growl": ("zero", 0.006),     # 0..1 amplitude-modulation depth
    "growl_rate": ("hold", 0.020),  # Hz
    "creak": ("zero", 0.008),     # 0..1 vocal fry
    "oq": ("hold", 0.010),        # glottal open quotient
    "grit": ("hold", 0.020),      # scales the voice's broadband noise floor
}


class Tracks:
    """A set of aligned control channels with a painting interface."""

    def __init__(self, duration_s: float):
        self.n = max(1, int(np.ceil(duration_s / FRAME_S)))
        self.data = {k: np.full(self.n, np.nan) for k in CHANNELS}

    # -- painting -----------------------------------------------------------
    def _idx(self, t: float) -> int:
        return int(round(t / FRAME_S))

    def ramp(self, ch: str, t0: float, t1: float, v0: float, v1: float | None = None) -> None:
        """Paint a linear ramp from ``v0`` at ``t0`` to ``v1`` at ``t1``."""
        if v1 is None:
            v1 = v0
        i0, i1 = self._idx(t0), self._idx(t1)
        if i1 < i0:
            i0, i1 = i1, i0
            v0, v1 = v1, v0
        i0c, i1c = max(i0, 0), min(i1, self.n - 1)
        if i1c < i0c:
            return
        if i1 == i0:
            self.data[ch][i0c:i1c + 1] = v1
            return
        idx = np.arange(i0c, i1c + 1)
        self.data[ch][i0c:i1c + 1] = v0 + (v1 - v0) * (idx - i0) / (i1 - i0)

    def hold(self, ch: str, t0: float, t1: float, v: float) -> None:
        self.ramp(ch, t0, t1, v, v)

    def poly(self, ch: str, times, values) -> None:
        """Paint a piecewise-linear curve through (time, value) points.

        Times that run backwards (which happens when gestures are squeezed at
        very high speaking rates) are clamped so the curve stays ordered.
        """
        ts, last = [], -1e18
        for t in times:
            last = max(t, last)
            ts.append(last)
        for k in range(len(ts) - 1):
            self.ramp(ch, ts[k], ts[k + 1], values[k], values[k + 1])

    # -- finalisation -------------------------------------------------------
    def finalize(self) -> dict[str, np.ndarray]:
        out = {}
        for ch, (kind, tau) in CHANNELS.items():
            a = self.data[ch].copy()
            bad = np.isnan(a)
            if bad.all():
                a[:] = 0.0
            elif kind == "zero":
                a[bad] = 0.0
            elif bad.any():
                good = np.flatnonzero(~bad)
                a = np.interp(np.arange(self.n), good, a[good])
            out[ch] = _smooth(a, tau)
        return out


def _smooth(a: np.ndarray, tau: float) -> np.ndarray:
    """Zero-phase smoothing with a Hann window of ``tau`` seconds half-width."""
    w = int(round(tau / FRAME_S))
    if w < 1:
        return a
    k = np.hanning(2 * w + 1)
    k /= k.sum()
    padded = np.pad(a, w, mode="edge")
    return np.convolve(padded, k, mode="valid")
