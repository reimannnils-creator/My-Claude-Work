"""Prosody planner: parsed text -> list of ``Unit`` with pitch, timing and energy.

The villager has no words, but it has intonation: statements fall, questions
rise, shouting gets louder and rougher, commas leave the melody hanging.
Per-word "mumble melody" is derived from a stable hash of the word, so the
same sentence always sounds the same (and different words sound different).
"""

from __future__ import annotations

from dataclasses import dataclass

from .events import event_units
from .phonology import FUNCTION_WORDS, Syllable, syllabify
from .textproc import Item, Word
from .units import Unit
from .util import hash01, hash_pm
from .voice import Voice

# pause after a phrase, by its terminal punctuation (seconds, before speed)
PHRASE_PAUSE = {".": 0.36, "!": 0.32, "?": 0.40, "…": 0.55, ",": 0.17, ";": 0.24, ":": 0.24, "": 0.0}

NUCLEUS_DUR = {2: 0.170, 1: 0.120, 0: 0.075}
ENERGY = {2: 1.0, 1: 0.82, 0: 0.62}


@dataclass
class _State:
    pitch: float = 0.0       # semitone offset (user / [pitch] modifier)
    speed: float = 1.0
    volume: float = 1.0


def plan(items: list[Item], voice: Voice, lang: str, seed: int = 0, pitch: float = 0.0,
         volume: float = 1.0, emphasis: float = 1.0) -> list[Unit]:
    """Build the full unit sequence for parsed input."""
    units: list[Unit] = []
    st = _State(pitch=pitch, volume=volume)
    event_count = 0
    prev_off = 0.0
    first_phrase = True
    for item in items:
        if item.kind == "mod":
            if item.name == "reset":
                st = _State(pitch=pitch, volume=volume)
            elif item.name == "pitch":
                st.pitch = pitch + item.value
            elif item.name == "speed":
                st.speed = max(0.3, item.value) if item.value else 1.0
            elif item.name in ("volume", "energy"):
                st.volume = volume * (item.value if item.value else 1.0)
        elif item.kind == "pause":
            units.append(Unit(kind="pause", pause=item.value))
        elif item.kind == "event":
            for u in event_units(item.name, int(item.value) if item.value >= 0 else event_count, seed):
                u.contour = [(f, p + st.pitch) for f, p in u.contour]
                u.energy *= st.volume
                u.rate = st.speed
                units.append(u)
            units.append(Unit(kind="pause", pause=0.12, rate=st.speed))
            event_count += 1
        elif item.kind == "phrase":
            new_units, prev_off = _plan_phrase(item, voice, lang, seed, st, prev_off, first_phrase,
                                               emphasis)
            for u in new_units:
                if u.kind == "syl":
                    u.rate *= st.speed                      # [speed] also applies to spoken text
            units += new_units
            first_phrase = False
    return units


def _plan_phrase(item: Item, voice: Voice, lang: str, seed: int, st: _State, prev_off: float,
                 first_phrase: bool, emphasis: float) -> tuple[list[Unit], float]:
    func_words = FUNCTION_WORDS.get(lang, FUNCTION_WORDS["en"])
    end = item.end
    q, ex = end == "?", end == "!"

    # --- syllabify ---------------------------------------------------------
    sylls: list[tuple[int, Word, Syllable]] = []
    for wi, w in enumerate(item.words):
        low = w.text.lower()
        fw = low in func_words and not w.caps
        for s in syllabify(w.text, lang, function_word=fw):
            sylls.append((wi, w, s))
    n = len(sylls)
    if n == 0:
        return [], prev_off

    register = st.pitch + (1.5 if ex else 0.5 if q else 0.0)
    mel = voice.melody * emphasis
    decl_total = 2.5 * min(1.0, n / 7.0) * (1.0 if not ex else 0.4)

    # word-level melody: a random walk (so neighbours stay related), centred per phrase
    offs: list[float] = []
    for _, w, s in sylls:
        if s.word_initial:
            prev_off = 0.4 * prev_off + 0.6 * hash_pm(w.text.lower(), seed, "melody") * 2.4
        offs.append(prev_off)
    centre = sum(offs) / n
    offs = [o - 0.7 * centre for o in offs]

    units: list[Unit] = []
    for k, (_, w, s) in enumerate(sylls):
        frac = k / max(1, n - 1)
        key = (w.text.lower(), seed)
        syl_j = hash_pm(*key, k, "syl") * 0.8

        # The original villager falls from ~190 Hz to ~100 Hz within each sound, so the accent
        # of a syllable is the *height of its glide start*, the plateau only drifts slowly.
        glide = {2: 9.0, 1: 5.0, 0: 2.6}[s.stress]
        if not s.word_initial and s.stress == 2:
            glide *= 0.8
        if w.caps or w.emph:
            glide += 3.0
        if ex:
            glide *= 1.25
        glide *= mel * (0.85 + 0.3 * hash01(*key, k, "g"))
        plateau = (register + offs[k] * mel + syl_j * mel - decl_total * (frac - 0.5)
                   + (0.6 if s.stress == 2 else 0.0))

        # --- contour shape: the originals do not repeat one sound; a falling "uh", an arch like
        # "HUH", a low flat grunt and a long drawl all occur
        shape = _pick_shape(s.stress, hash01(*key, k, "shape"), voice.variety)

        # --- duration / energy
        dur = NUCLEUS_DUR[s.stress] * (1.2 if s.long else 0.92)
        dur *= 1.0 + (0.13 + 0.15 * voice.variety) * hash_pm(*key, k, "dur")
        energy = ENERGY[s.stress] * st.volume * (1.0 + 0.12 * voice.variety * hash_pm(*key, k, "en"))
        if w.caps or w.emph:
            dur *= 1.12
            energy *= 1.22
        if ex:
            energy *= 1.18
            dur *= 0.93
        energy *= 1.0 - 0.12 * frac

        onset = s.onset
        # vowel-initial syllables start with the villager's breathy "h-"
        if onset == "" and hash01(*key, k, "h") < (0.85 if (first_phrase and k == 0) else 0.55):
            onset = "h"
        if onset == "r" and voice.growl >= 0.35:
            onset = "hr"
        coda = s.coda

        # optional nasal murmur at syllable end (off for the default villager)
        p_hum = voice.coda_hum * (0.95 if s.stress == 2 else 0.35 if s.stress == 1 else 0.15)
        hum_coda = coda == "" and hash01(*key, k, "hum") < p_hum

        if shape == "drawl":
            dur *= 1.55
        elif shape == "low":
            dur *= 0.9
            energy *= 0.85
        u = Unit(onset=onset, v1=s.v1, v2=s.v2, coda=coda, dur=dur, energy=energy,
                 hum_coda=hum_coda, tag=w.text)
        if w.caps or ex:
            u.growl = 0.3 if w.caps else 0.15
        u.creak = 0.15 if s.stress == 0 else 0.0
        if shape == "arch":
            u.contour = [(0.0, plateau + 0.55 * glide), (0.22, plateau + 1.1 * glide),
                         (0.55, plateau + 0.35 * glide), (0.8, plateau), (1.0, plateau - 0.7)]
        elif shape == "low":
            u.creak = max(u.creak, 0.3)
            u.contour = [(0.0, plateau + 0.3 * glide), (0.25, plateau + 0.15 * glide),
                         (0.5, plateau + 0.05 * glide), (0.75, plateau), (1.0, plateau - 0.8)]
        elif shape == "drawl":
            u.creak = max(u.creak, 0.25)
            u.contour = [(0.0, plateau + glide), (0.3, plateau + 0.8 * glide),
                         (0.6, plateau + 0.3 * glide), (0.85, plateau), (1.0, plateau - 1.0)]
        else:
            u.contour = [(0.0, plateau + glide), (0.18, plateau + 0.72 * glide),
                         (0.42, plateau + 0.2 * glide), (0.7, plateau), (1.0, plateau - 0.7)]

        # inter-word gap
        if s.word_final and k < n - 1:
            u.gap_after = 0.020 + 0.030 * hash01(*key, "gap")
            if w.punct and w.punct[0] in ",;:":
                u.gap_after += 0.05
            # now and then the villager hesitates
            if hash01(*key, k, "hesitate") < 0.12 * voice.variety:
                u.gap_after += 0.10 + 0.12 * hash01(*key, k, "hesitate2")
        units.append(u)

    _shape_phrase_end(units, end, voice)
    pause = PHRASE_PAUSE.get(end, 0.0)
    if pause:
        units.append(Unit(kind="pause", pause=pause))
    return units, prev_off


def _pick_shape(stress: int, r: float, variety: float) -> str:
    """Deterministic choice of a syllable's pitch shape; ``variety`` 0 keeps the plain falling glide."""
    if stress == 2:
        probs = (("arch", 0.30), ("drawl", 0.15))
    elif stress == 1:
        probs = (("arch", 0.20), ("low", 0.30))
    else:
        probs = (("low", 0.55),)
    acc = 0.0
    for name, p in probs:
        acc += p * min(variety, 1.5)
        if r < acc:
            return name
    return "fall"


def _shape_phrase_end(units: list[Unit], end: str, voice: Voice) -> None:
    """Final-syllable intonation: statements sink, questions rise like the original "haggle"."""
    syl = [u for u in units if u.kind == "syl"]
    last = syl[-1]
    last.final = True
    mel = voice.melody
    plateau = last.contour[3][1]                       # where the glide settles

    if end == "?":
        # haggle1 rises ~+7 st in 0.1 s, haggle2 ~+4 st: rise from a low start
        last.dur *= 1.3
        last.contour = [(0.0, plateau + 1.0), (0.3, plateau + 1.5 * mel),
                        (0.7, plateau + 5.0 * mel), (1.0, plateau + 8.0 * mel)]
        if len(syl) >= 2:
            syl[-2].contour = [(f, p - 1.0 * f) for f, p in syl[-2].contour]
    elif end == "!":
        last.dur *= 1.2
        last.energy *= 1.15
        last.growl = max(last.growl, 0.2)
        last.contour = [(0.0, plateau + 11.0 * mel), (0.2, plateau + 8.0 * mel),
                        (0.6, plateau + 1.0), (1.0, plateau - 2.0)]
    elif end in (",", ";", ":"):
        last.dur *= 1.1
        last.final = False
        last.contour = [(0.0, plateau + 6.0 * mel), (0.3, plateau + 3.0 * mel),
                        (1.0, plateau + 2.5 * mel)]       # hangs in the air: continuation
    elif end == "…":
        last.dur *= 1.6
        last.energy *= 0.8
        last.rate = 0.85
        last.contour = [(0.0, plateau + 7.0 * mel), (0.4, plateau + 1.0), (1.0, plateau - 4.0)]
        last.creak = 0.7
        last.growl = max(last.growl, 0.3)
    else:                                                      # statement: sink into creak
        last.dur *= 1.3
        last.energy *= 0.95
        last.contour = [(0.0, plateau + 9.0 * mel), (0.2, plateau + 6.0 * mel),
                        (0.5, plateau + 1.0), (1.0, plateau - 2.6)]
        last.creak = max(last.creak, 0.5)
