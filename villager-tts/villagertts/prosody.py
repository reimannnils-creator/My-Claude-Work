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

NUCLEUS_DUR = {2: 0.150, 1: 0.112, 0: 0.078}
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
            for u in event_units(item.name, int(item.value) if item.value else event_count, seed):
                u.contour = [(f, p + st.pitch) for f, p in u.contour]
                u.energy *= st.volume
                u.rate = st.speed
                units.append(u)
            units.append(Unit(kind="pause", pause=0.12, rate=st.speed))
            event_count += 1
        elif item.kind == "phrase":
            new_units, prev_off = _plan_phrase(item, voice, lang, seed, st, prev_off, first_phrase,
                                               emphasis)
            units += new_units
            first_phrase = False
    return units


def _plan_phrase(item: Item, voice: Voice, lang: str, seed: int, st: _State, prev_off: float,
                 first_phrase: bool, emphasis: float) -> tuple[list[Unit], float]:
    func_words = FUNCTION_WORDS.get(lang, FUNCTION_WORDS["en"])
    end = item.end
    q, ex, ell = end == "?", end == "!", end == "…"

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

    register = st.pitch + (1.6 if ex else 0.9 if q else 0.0)
    rng_range = (1.5 if ex else 1.0) * voice.melody * emphasis
    decl_total = 2.8 * min(1.0, n / 7.0) * (1.0 if not ex else 0.5)

    # word-level melody: a random walk (so neighbours stay related), centred per phrase
    offs: list[float] = []
    for k, (wi, w, s) in enumerate(sylls):
        if s.word_initial:
            prev_off = 0.4 * prev_off + 0.6 * hash_pm(w.text.lower(), seed, "melody") * 4.0
        offs.append(prev_off)
    centre = sum(offs) / n
    offs = [o - 0.7 * centre for o in offs]

    units: list[Unit] = []
    for k, (wi, w, s) in enumerate(sylls):
        frac = k / max(1, n - 1)
        key = (w.text.lower(), seed)
        off = offs[k]
        syl_j = hash_pm(*key, k, "syl") * 1.0

        accent = {2: 1.25, 1: 0.2, 0: -0.9}[s.stress] * voice.melody
        if w.caps or w.emph:
            accent += 2.4
        p = register + (off * rng_range) + accent + syl_j * voice.melody - decl_total * (frac - 0.5)

        # --- duration / energy
        dur = NUCLEUS_DUR[s.stress] * (1.2 if s.long else 0.92)
        dur *= 1.0 + 0.13 * hash_pm(*key, k, "dur")
        energy = ENERGY[s.stress] * st.volume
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

        # --- nasal hum at syllable end ("hmm")
        p_hum = voice.coda_hum * (0.95 if s.stress == 2 else 0.35 if s.stress == 1 else 0.15)
        if k == n - 1:
            p_hum = min(1.0, p_hum + 0.4)
        hum_coda = coda == "" and hash01(*key, k, "hum") < p_hum

        u = Unit(onset=onset, v1=s.v1, v2=s.v2, coda=coda, dur=dur, energy=energy,
                 hum_coda=hum_coda, tag=w.text)
        if w.caps or ex:
            u.growl = 0.25 if w.caps else 0.12
        u.contour = [(0.0, p - 0.7), (0.30, p + 0.5 + (0.5 if s.stress == 2 else 0.0)),
                     (0.65, p + 0.2), (1.0, p - 0.8)]

        # inter-word gap
        if s.word_final and k < n - 1:
            u.gap_after = 0.028 + 0.030 * hash01(*key, "gap")
            if w.punct and w.punct[0] in ",;:":
                u.gap_after += 0.05
        units.append(u)

    _shape_phrase_end(units, end, voice)
    pause = PHRASE_PAUSE.get(end, 0.0)
    if end == "":
        pause = 0.0
    if pause:
        units.append(Unit(kind="pause", pause=pause))
    return units, prev_off


def _shape_phrase_end(units: list[Unit], end: str, voice: Voice) -> None:
    syl = [u for u in units if u.kind == "syl"]
    last = syl[-1]
    last.final = True
    mel = voice.melody

    def shift(u: Unit, d: float) -> None:
        u.contour = [(f, p + d) for f, p in u.contour]

    if end == "?":
        if len(syl) >= 2:
            shift(syl[-2], 0.6)
            syl[-2].contour = [(f, p + 0.8 * f) for f, p in syl[-2].contour]
        p0 = last.contour[0][1]
        last.dur *= 1.35
        last.hum_coda = True
        last.contour = [(0.0, p0 - 0.2), (0.35, p0 + 1.2 * mel), (0.75, p0 + 4.0 * mel),
                        (1.0, p0 + 6.0 * mel)]
    elif end == "!":
        p0 = last.contour[0][1]
        last.dur *= 1.15
        last.energy *= 1.15
        last.growl = max(last.growl, 0.22)
        last.contour = [(0.0, p0 + 1.5), (0.3, p0 + 3.2 * mel), (0.7, p0 + 0.4), (1.0, p0 - 3.0)]
    elif end in (",", ";", ":"):
        p0 = last.contour[0][1]
        last.dur *= 1.15
        last.final = False
        last.contour = [(f, p + 1.8 * mel * f) for f, p in last.contour]
        last.hum_coda = last.hum_coda or bool(hash01(len(units), "c") < 0.5)
    elif end == "…":
        last.dur *= 1.7
        last.energy *= 0.8
        last.hum_coda = True
        last.rate = 0.82
        last.contour = [(f, p - 3.5 * f) for f, p in last.contour]
        last.creak = 0.6
    else:                                                      # statement
        last.dur *= 1.4
        last.hum_coda = True if last.coda == "" else last.hum_coda
        last.energy *= 0.92
        last.contour = [(f, p - 3.6 * f * f) for f, p in last.contour]
