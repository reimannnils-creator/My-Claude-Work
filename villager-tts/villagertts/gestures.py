"""Turns a ``Unit`` into control-track movements (the "articulation").

A villager syllable is: [onset gesture] [voiced nucleus, nasalized] [coda].
The nucleus keeps the colour of the letters' vowel (shifted towards the
hum shape); onset and coda are heavily reduced versions of the real
consonants, scaled by ``Voice.articulation``.
"""

from __future__ import annotations

import numpy as np

from .phones import CODAS, HUM_SHAPE, MURMUR_SHAPE, ONSETS, vowel_formants
from .tracks import Tracks
from .units import Unit
from .util import hash01
from .voice import Voice

PEAK = 1.0
BASE_TILT = 3600.0


def unit_duration(u: Unit, voice: Voice, rate: float) -> float:
    """Total time the unit occupies (so the caller can lay units out)."""
    rate = rate * u.rate
    if u.kind == "pause":
        return u.pause / rate
    on = ONSETS[u.onset].dur if u.onset_dur is None else u.onset_dur
    co = CODAS[_coda_class(u)].dur
    return (on + u.dur + co) / rate


def _coda_class(u: Unit) -> str:
    if u.coda == "" and u.hum_coda:
        return "m"
    return u.coda


def paint_unit(tr: Tracks, u: Unit, t0: float, voice: Voice, rate: float, index: int = 0) -> float:
    """Paint ``u`` starting at ``t0``; returns the end time. ``index`` seeds its small random choices."""
    rate = rate * u.rate
    if u.kind == "pause":
        return t0 + u.pause / rate

    art = voice.articulation
    on = ONSETS[u.onset]
    cc = _coda_class(u)
    co = CODAS[cc]
    d_on = (on.dur if u.onset_dur is None else u.onset_dur) / rate
    d_nuc = u.dur / rate
    d_co = co.dur / rate

    tn0 = t0 + d_on
    tn1 = tn0 + d_nuc
    te = tn1 + d_co
    peak = PEAK * u.energy
    vpeak = peak * u.voicing          # periodic part only

    # ------------------------------------------------------------- pitch
    span = te - t0
    times = [t0 + f * span for f, _ in u.contour]
    vals = [v for _, v in u.contour]
    tr.poly("pitch", times, vals)

    # --------------------------------------------------------- formants
    f_v1 = np.array(vowel_formants(u.v1, voice.hum, voice.shape))
    f_v2 = np.array(vowel_formants(u.v2 or u.v1, voice.hum, voice.shape))
    hum = np.array(voice.shape or HUM_SHAPE)
    murmur = np.array(MURMUR_SHAPE)

    start_f = f_v1.copy()
    if u.onset == "j":
        start_f = np.array(vowel_formants("i", voice.hum, voice.shape))
    elif u.onset == "w":
        start_f = np.array(vowel_formants("u", voice.hum, voice.shape))
    elif u.onset == "r":
        start_f = f_v1.copy()
        start_f[2] = 1750.0          # the typical rhotic F3 dip
    elif u.onset == "l":
        start_f = f_v1.copy()
        start_f[1] = 1050.0

    nuc_a = tn0 + 0.22 * d_nuc
    nuc_b = tn1 - 0.12 * d_nuc
    names = ("f1", "f2", "f3", "f4")
    for k, name in enumerate(names):
        tr.ramp(name, t0, tn0 + 0.05 * d_nuc, start_f[k])
        tr.ramp(name, tn0 + 0.05 * d_nuc, nuc_a, start_f[k], f_v1[k])
        tr.ramp(name, nuc_a, nuc_b, f_v1[k], f_v2[k])
        tr.ramp(name, nuc_b, tn1, f_v2[k])
    nasal_coda = co.kind == "nasal"
    for k, name in enumerate(names):
        end_f = murmur[k] if nasal_coda else (hum[k] * 0.35 + f_v2[k] * 0.65)
        tr.ramp(name, tn1, tn1 + 0.6 * d_co, f_v2[k], end_f)
        tr.ramp(name, tn1 + 0.6 * d_co, te, end_f)
    if co.kind == "rhotic":
        tr.ramp("f3", tn1, te, f_v2[2], 1750.0)

    if on.kind == "nasal":
        for k, name in enumerate(names):
            tr.ramp(name, t0, t0 + 0.7 * d_on, murmur[k])
            tr.ramp(name, t0 + 0.7 * d_on, tn0 + 0.20 * d_nuc, murmur[k], f_v1[k])

    tr.hold("b1", t0, te, voice.bw1)
    tr.hold("b2", t0, te, voice.bw2)

    # ------------------------------------------------------------ nasality
    vn = voice.nasality if u.nasal is None else u.nasal
    tr.ramp("nasal", t0, tn0, vn if on.kind != "nasal" else 1.0)
    if on.kind == "nasal":
        tr.ramp("nasal", tn0, tn0 + 0.25 * d_nuc, 1.0, vn)
    else:
        tr.hold("nasal", tn0, tn1 - 0.35 * d_nuc, vn)
    if nasal_coda:
        tr.ramp("nasal", tn1 - 0.35 * d_nuc, tn1, vn, 1.0)
        tr.hold("nasal", tn1, te, 1.0)
    else:
        tr.ramp("nasal", tn1 - 0.35 * d_nuc, tn1, vn, min(1.0, vn + 0.1))
        tr.hold("nasal", tn1, te, min(1.0, vn + 0.1))
    if co.kind == "lateral":
        tr.hold("nasal", tn1, te, 0.5)

    # ------------------------------------------------------------- closure
    tr.hold("closure", t0, te, 0.0)
    if on.kind == "nasal":
        tr.ramp("closure", t0, t0 + 0.12 * d_on, 0.0, on.closure)
        tr.hold("closure", t0 + 0.12 * d_on, t0 + 0.72 * d_on, on.closure)
        tr.ramp("closure", t0 + 0.72 * d_on, tn0 + 0.12 * d_nuc, on.closure, 0.0)
    if on.kind == "stop":
        tr.ramp("closure", t0, t0 + 0.2 * d_on, 0.0, on.closure * (0.4 + 0.6 * art))
        tr.ramp("closure", tn0 - 0.01, tn0 + 0.01, on.closure * (0.4 + 0.6 * art), 0.0)
    if nasal_coda:
        tr.ramp("closure", tn1 - 0.025 / rate, tn1 + 0.025 / rate, 0.0, co.closure)
        tr.hold("closure", tn1 + 0.025 / rate, te - 0.012, co.closure)
        tr.ramp("closure", te - 0.012, te, co.closure, co.closure * 0.8)

    # ----------------------------------------------------------- spectral tilt
    tilt = BASE_TILT * (0.78 + 0.3 * min(u.energy, 1.4))
    tr.hold("tilt", t0, te, tilt)
    if nasal_coda or on.kind == "nasal":
        # whatever leaves through the nose is darker
        pass

    # ------------------------------------------------------- glottal quality
    tr.hold("grit", t0, te, u.grit)
    tr.hold("oq", t0, te, 0.62 + 0.14 * u.breath)
    if on.kind in ("breath", "growl_breath"):
        tr.ramp("oq", t0, tn0 + 0.15 * d_nuc, 0.82, 0.62 + 0.14 * u.breath)

    # ------------------------------------------------------------- voicing
    start_voice = t0 + 0.004
    if on.kind in ("breath", "growl_breath", "fric", "stop"):
        start_voice = tn0 - (0.012 if on.kind != "stop" else 0.0)
    av_t = [t0]
    av_v = [0.0]
    if on.kind in ("breath", "growl_breath", "fric"):
        av_t += [start_voice, tn0 + 0.20 * d_nuc]
        av_v += [0.0, vpeak * 0.95]
    elif on.kind == "stop":
        # voicing leaks through the closure, then restarts with the release
        av_t = [t0, t0 + 0.004, tn0 - 0.004, tn0 + 0.014, tn0 + 0.22 * d_nuc]
        av_v = [0.0, on.voiced * vpeak * 0.6, on.voiced * vpeak * 0.6, vpeak * 0.85, vpeak * 0.95]
    elif on.kind == "nasal":
        av_t += [t0 + 0.012, t0 + 0.70 * d_on, tn0 + 0.20 * d_nuc]
        av_v += [on.voiced * vpeak, on.voiced * vpeak, vpeak * 0.95]
    else:
        # vowel-initial / liquid / glide: soft glottal onset
        av_t += [tn0 + 0.20 * d_nuc + 0.012]
        av_v += [vpeak * 0.9]
        if d_on > 0:
            av_t.insert(1, t0 + 0.008)
            av_v.insert(1, 0.30 * vpeak)
    # gentle arch over the nucleus
    av_t += [tn0 + 0.55 * d_nuc, tn1 - 0.15 * d_nuc]
    av_v += [vpeak * 1.0, vpeak * 0.9]
    # release
    if nasal_coda:
        av_t += [tn1 + 0.04 / rate, te - 0.01, te + 0.006]
        av_v += [vpeak * co.voiced * 0.95, vpeak * co.voiced * 0.62, 0.0]
    elif co.kind in ("fric", "breath", "stop"):
        av_t += [tn1 + 0.015, tn1 + 0.04]
        av_v += [vpeak * 0.55, 0.0]
    elif co.kind == "rhotic":
        av_t += [tn1 + 0.02, te - 0.01, te + 0.005]
        av_v += [vpeak * 0.85, vpeak * 0.45, 0.0]
    else:
        # the sound fades rather than stops: ~100 ms for phrase-final units
        tail = min(0.10, 0.30 * d_nuc + 0.03) if u.final else 0.022
        av_t += [tn1 + 0.45 * d_co, te + 0.45 * tail, te + tail]
        av_v += [vpeak * 0.6, vpeak * 0.2, 0.0]
    tr.poly("av", av_t, av_v)

    # ------------------------------------------------- aspiration / frication
    if on.kind == "breath":
        lvl = on.noise * (0.55 + 0.45 * art) * min(peak, 1.2)
        tr.poly("ah", [t0, t0 + 0.008, tn0 - 0.004, tn0 + 0.035],
                [0.0, lvl, lvl * 0.8, 0.0])
    elif on.kind == "growl_breath":
        lvl = on.noise * (0.55 + 0.45 * art) * min(peak, 1.2)
        tr.poly("ah", [t0, t0 + 0.008, tn0 - 0.01, tn0 + 0.03],
                [0.0, lvl, lvl * 0.7, 0.0])
    if u.breath > 0:
        tr.ramp("ah", tn0, tn1, 0.30 * u.breath * peak)
    if co.kind == "breath":
        lvl = co.noise * (0.5 + 0.5 * art) * min(peak, 1.2)
        tr.poly("ah", [tn1, tn1 + 0.015, te - 0.01, te],
                [0.0, lvl, lvl * 0.5, 0.0])

    if on.kind == "fric":
        lvl = on.noise * (0.2 + 0.8 * art) * min(peak, 1.2)
        tr.poly("af", [t0, t0 + 0.012, tn0 - 0.01, tn0 + 0.006], [0.0, lvl, lvl * 0.9, 0.0])
        tr.hold("ffc", t0, tn0 + 0.01, on.center)
    elif on.kind == "stop":
        lvl = on.noise * (0.15 + 0.85 * art) * min(peak, 1.2)
        tr.poly("af", [tn0 - 0.010, tn0 - 0.006, tn0 + 0.004, tn0 + 0.014],
                [0.0, lvl, lvl * 0.5, 0.0])
        tr.hold("ffc", tn0 - 0.012, tn0 + 0.016, on.center)
    if co.kind == "fric":
        lvl = co.noise * (0.2 + 0.8 * art) * min(peak, 1.2)
        tr.poly("af", [tn1, tn1 + 0.012, te - 0.015, te], [0.0, lvl, lvl * 0.8, 0.0])
        tr.hold("ffc", tn1, te, co.center)
    elif co.kind == "stop":
        lvl = co.noise * (0.2 + 0.8 * art) * min(peak, 1.2)
        tr.poly("af", [tn1 + 0.012, tn1 + 0.017, tn1 + 0.026, tn1 + 0.034], [0.0, lvl, lvl * 0.4, 0.0])
        tr.hold("ffc", tn1 + 0.01, tn1 + 0.036, co.center)

    # ---------------------------------------------------------------- growl
    g_on = 0.0
    if on.kind == "growl_breath":
        g_on = 0.75
    elif on.kind == "rhotic":
        g_on = 0.55
    g_co = 0.6 if co.kind == "rhotic" else 0.0
    g = u.growl
    if g_on > 0:
        tr.poly("growl", [t0, t0 + 0.4 * d_on, tn0 + 0.55 * d_nuc, tn0 + 0.9 * d_nuc],
                [0.0, g_on, max(g, g_on * 0.5), g])
    if g > 0:
        tr.ramp("growl", tn0 + 0.15 * d_nuc, tn1 - 0.05 * d_nuc, g)
    if g_co > 0:
        tr.poly("growl", [tn1 - 0.2 * d_nuc, tn1 + 0.2 * d_co, te], [g, g_co, g_co * 0.4])
    rate_hz = voice.growl_rate * (0.85 + 0.3 * hash01(u.tag, index, "growl"))
    tr.hold("growl_rate", t0, te, rate_hz)

    # ----------------------------------------------------------------- creak
    cr = u.creak
    if u.final:
        tr.poly("creak", [tn0 + 0.45 * d_nuc, tn1, te], [cr, max(cr, 0.55), max(cr, 0.8)])
    elif cr > 0:
        tr.ramp("creak", tn0, tn1, cr)

    return te
