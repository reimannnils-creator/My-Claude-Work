"""Rule-based grapheme-to-"villager-phoneme" conversion and syllabification.

This is deliberately not a full G2P: a villager only needs to know where the
syllables are, what vowel colour they carry and roughly which consonant sits
at the edges. German and English are covered; other Latin-script languages
fall through the English rules, which is good enough for humming.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

# --------------------------------------------------------------- phoneme model
# ("C", symbol)                    consonant
# ("V", v1, v2, long)              vowel / diphthong
Phone = tuple

ONSET_MAP = {
    "m": "m", "n": "n", "ng": "n", "p": "pb", "b": "pb", "t": "td", "d": "td", "k": "kg",
    "g": "kg", "s": "s", "sh": "sh", "f": "f", "ch": "ch", "h": "h", "r": "r", "l": "l",
    "j": "j", "w": "w",
}
CODA_MAP = {
    "m": "m", "n": "n", "ng": "n", "p": "stop", "b": "stop", "t": "stop", "d": "stop",
    "k": "stop", "g": "stop", "s": "s", "sh": "sh", "f": "f", "ch": "ch", "h": "h",
    "r": "r", "l": "l", "j": "", "w": "",
}
# which consonant of a cluster speaks for the cluster (higher = wins)
_ONSET_PRIO = {"h": 5, "sh": 6, "s": 6, "ch": 6, "f": 5, "m": 4, "n": 4, "ng": 4, "p": 3, "b": 3,
               "t": 3, "d": 3, "k": 3, "g": 3, "r": 2, "l": 1, "j": 2, "w": 2}
_CODA_PRIO = {"m": 6, "n": 6, "ng": 6, "r": 5, "s": 4, "sh": 4, "ch": 4, "f": 3, "h": 2,
              "p": 3, "b": 3, "t": 3, "d": 3, "k": 3, "g": 3, "l": 2, "j": 0, "w": 0}

FUNCTION_WORDS = {
    "de": {"der", "die", "das", "den", "dem", "des", "ein", "eine", "einen", "einem", "einer",
           "und", "oder", "aber", "ich", "du", "er", "sie", "es", "wir", "ihr", "mich", "dich",
           "mir", "dir", "ist", "bin", "bist", "sind", "war", "hat", "habe", "hast", "zu", "zum",
           "zur", "von", "vom", "mit", "bei", "auf", "in", "im", "an", "am", "aus", "für", "nach",
           "so", "da", "dass", "ob", "wie", "wo", "was", "mein", "dein", "sein", "ihr", "nicht",
           "auch", "nur", "noch", "dann", "wenn"},
    "en": {"the", "a", "an", "and", "or", "but", "i", "you", "he", "she", "it", "we", "they", "me",
           "him", "her", "us", "them", "is", "am", "are", "was", "were", "be", "to", "of", "in",
           "on", "at", "for", "with", "from", "by", "as", "so", "that", "if", "my", "your", "his",
           "its", "our", "their", "not", "do", "does", "did", "have", "has", "had", "will", "can"},
}

_DE_UNSTRESSED_PREFIX = ("be", "ge", "ver", "er", "zer", "ent", "emp", "miss")
_EN_UNSTRESSED_PREFIX = ("be", "de", "re", "ex", "pre", "con", "dis", "per")


@dataclass
class Syllable:
    onset: str = ""          # onset gesture class ("" = none)
    v1: str = "@"
    v2: str | None = None
    coda: str = ""
    long: bool = False
    stress: int = 0          # 0 reduced, 1 normal, 2 primary
    onset_letter: str = ""   # first letter of the onset consonant, for flavour
    word_initial: bool = False
    word_final: bool = False


# ------------------------------------------------------------------------ G2P
_VOWEL_LETTERS = set("aeiouyäöü")


def _clean(word: str) -> str:
    word = unicodedata.normalize("NFC", word.lower())
    word = word.replace("ß", "ss")
    word = re.sub(r"[’']", "", word)
    # strip other accents but keep ä ö ü
    out = []
    for ch in word:
        if ch in "äöü":
            out.append(ch)
        else:
            d = unicodedata.normalize("NFD", ch)
            out.append(d[0] if d else ch)
    return re.sub(r"[^a-zäöü]", "", "".join(out))


def g2p(word: str, lang: str) -> list[Phone]:
    w = _clean(word)
    if not w:
        return []
    de = lang == "de"
    out: list[Phone] = []
    i = 0
    n = len(w)

    def peek(k: int) -> str:
        return w[i:i + k]

    def is_v(idx: int) -> bool:
        return 0 <= idx < n and w[idx] in _VOWEL_LETTERS

    while i < n:
        c = w[i]
        # ------------------------------------------------ consonant digraphs
        if peek(4) == "tsch":
            out.append(("C", "ch")); i += 4; continue
        if peek(3) == "sch":
            out.append(("C", "sh")); i += 3; continue
        if peek(3) == "tch":
            out.append(("C", "ch")); i += 3; continue
        if peek(3) == "igh" and not de:
            out.append(("V", "a", "i", True)); i += 3; continue
        if peek(2) == "ch":
            out.append(("C", "ch")); i += 2; continue
        if peek(2) == "sh":
            out.append(("C", "sh")); i += 2; continue
        if peek(2) == "ck":
            out.append(("C", "k")); i += 2; continue
        if peek(2) in ("ph", "pf"):
            out.append(("C", "f")); i += 2; continue
        if peek(2) == "qu":
            out.append(("C", "k")); out.append(("C", "w")); i += 2; continue
        if peek(2) == "ng":
            out.append(("C", "ng")); i += 2; continue
        if peek(2) == "nk":
            out.append(("C", "ng")); out.append(("C", "k")); i += 2; continue
        if peek(2) == "th":
            out.append(("C", "t" if de else "f")); i += 2; continue
        if peek(2) == "tz":
            out.append(("C", "s")); i += 2; continue
        if peek(2) == "dt":
            out.append(("C", "t")); i += 2; continue
        if peek(2) == "gh" and not de:
            if i > 0 and is_v(i - 1):
                i += 2; continue                       # night, though
            out.append(("C", "g")); i += 2; continue
        if peek(2) == "kn" and i == 0:
            out.append(("C", "n")); i += 2; continue
        if peek(2) == "wr" and i == 0 and not de:
            out.append(("C", "r")); i += 2; continue
        if peek(2) == "wh" and i == 0 and not de:
            out.append(("C", "w")); i += 2; continue
        if i == 0 and de and peek(2) in ("st", "sp"):
            out.append(("C", "sh")); out.append(("C", w[1])); i += 2; continue
        if c == "x":
            out.append(("C", "k")); out.append(("C", "s")); i += 1; continue
        # ---------------------------------------------------- vowel digraphs
        if de:
            if peek(2) in ("ei", "ai", "ey", "ay"):
                out.append(("V", "a", "i", True)); i += 2; continue
            if peek(2) in ("eu", "äu"):
                out.append(("V", "o", "i", True)); i += 2; continue
            if peek(2) == "au":
                out.append(("V", "a", "u", True)); i += 2; continue
            if peek(2) == "ie":
                out.append(("V", "i", None, True)); i += 2; continue
            if peek(2) in ("aa", "ee", "oo"):
                out.append(("V", c, None, True)); i += 2; continue
            if c in _VOWEL_LETTERS and i + 1 < n and w[i + 1] == "h" and (i + 2 >= n or not is_v(i + 2)):
                out.append(("V", _de_vowel(c), None, True)); i += 2; continue    # Lengthening h
        else:
            if peek(3) == "eigh":
                out.append(("V", "e", "i", True)); i += 4; continue
            if peek(2) in ("ee", "ea", "ie", "ei"):
                out.append(("V", "i", None, True)); i += 2; continue
            if peek(2) == "ey" and i + 2 >= n:
                out.append(("V", "i", None, True)); i += 2; continue
            if peek(2) in ("oo", "ew", "ue", "ui"):
                out.append(("V", "u", None, True)); i += 2; continue
            if peek(2) in ("ou", "ow"):
                out.append(("V", "a", "u", True)); i += 2; continue
            if peek(2) in ("oi", "oy"):
                out.append(("V", "o", "i", True)); i += 2; continue
            if peek(2) in ("ai", "ay", "ei", "ey"):
                out.append(("V", "e", "i", True)); i += 2; continue
            if peek(2) in ("au", "aw"):
                out.append(("V", "O", None, True)); i += 2; continue
            if peek(2) in ("oa",):
                out.append(("V", "o", "u", True)); i += 2; continue
        # ------------------------------------------------------ single letters
        if c in _VOWEL_LETTERS:
            out.append(_single_vowel(w, i, de)); i += 1; continue
        if c == "h":
            if i > 0 and is_v(i - 1) and de:
                i += 1; continue
            out.append(("C", "h")); i += 1; continue
        if c in "bp":
            out.append(("C", c)); i += 1; continue
        if c in "dt":
            out.append(("C", c)); i += 1; continue
        if c in "kq":
            out.append(("C", "k")); i += 1; continue
        if c == "g":
            if not de and i + 1 < n and w[i + 1] in "eiy":
                out.append(("C", "ch")); i += 1; continue
            out.append(("C", "g")); i += 1; continue
        if c == "c":
            if i + 1 < n and w[i + 1] in "eiy":
                out.append(("C", "s"))
            else:
                out.append(("C", "k"))
            i += 1; continue
        if c in "sz":
            out.append(("C", "s")); i += 1; continue
        if c == "f":
            out.append(("C", "f")); i += 1; continue
        if c == "v":
            out.append(("C", "f")); i += 1; continue
        if c == "w":
            out.append(("C", "f" if de else "w")); i += 1; continue
        if c == "j":
            out.append(("C", "j" if de else "ch")); i += 1; continue
        if c in "mnrl":
            out.append(("C", c)); i += 1; continue
        i += 1
    # collapse doubled consonants (ll, ss, tt ...)
    collapsed: list[Phone] = []
    for ph in out:
        if collapsed and ph[0] == "C" and collapsed[-1] == ph and ph[1] not in ("k",):
            continue
        collapsed.append(ph)
    return _magic_e(collapsed, w, de)


def _de_vowel(c: str) -> str:
    return {"ä": "E", "ö": "Q", "ü": "y", "y": "i"}.get(c, c)


def _single_vowel(w: str, i: int, de: bool) -> Phone:
    c = w[i]
    n = len(w)
    nxt = w[i + 1:i + 3]
    # closed syllable: followed by 2+ consonants or word-final consonant
    cons_after = 0
    j = i + 1
    while j < n and w[j] not in _VOWEL_LETTERS:
        cons_after += 1
        j += 1
    word_end = j >= n
    closed = cons_after >= 2 or (cons_after == 1 and word_end)
    if de:
        v = _de_vowel(c)
        if c == "e" and i == n - 1:
            return ("V", "@", None, False)
        if c == "e" and nxt in ("n", "r", "l", "m", "s", "t") and j >= n:
            return ("V", "@", None, False)           # -en, -er, -el ...
        if c == "e" and closed:
            v = "E"
        if c == "o" and closed:
            v = "O"
        return ("V", v, None, not closed)
    # English
    if c == "e" and i == n - 1:
        return ("V", "@", None, False)                # silent / reduced final e (handled later)
    if c == "a":
        return ("V", "E", None, False) if closed else ("V", "e", "i", True)
    if c == "e":
        return ("V", "E", None, False) if closed else ("V", "i", None, True)
    if c == "i":
        return ("V", "i", None, False) if closed else ("V", "a", "i", True)
    if c == "o":
        return ("V", "O", None, False) if closed else ("V", "o", "u", True)
    if c == "u":
        return ("V", "@", None, False) if closed else ("V", "u", None, True)
    if c == "y":
        return ("V", "i", None, i == n - 1) if i > 0 else ("C", "j")
    return ("V", "@", None, False)


def _magic_e(phones: list[Phone], w: str, de: bool) -> list[Phone]:
    """English silent final e: drop it (the vowel before it already considered it open)."""
    if de or len(w) < 3 or not w.endswith("e") or w[-2] in _VOWEL_LETTERS:
        return phones
    if w.endswith("le") and w[-3] not in _VOWEL_LETTERS:
        return phones                                   # table, little: syllabic "l" keeps its schwa
    if phones and phones[-1][0] == "V" and phones[-1][1] == "@":
        # only drop when there is an earlier vowel; otherwise it is the only nucleus ("the")
        if any(p[0] == "V" for p in phones[:-1]):
            return phones[:-1]
    return phones


# ------------------------------------------------------------- syllabification
def syllabify(word: str, lang: str, function_word: bool = False) -> list[Syllable]:
    phones = g2p(word, lang)
    if not phones:
        return []
    nuclei = [k for k, p in enumerate(phones) if p[0] == "V"]
    if not nuclei:
        return _vowelless(phones)

    syls: list[Syllable] = []
    # consonants before the first nucleus
    prev_end = 0
    for idx, k in enumerate(nuclei):
        start_cluster = phones[prev_end:k]
        if idx == 0:
            onset_c = start_cluster
        else:
            # distribute the intervocalic cluster: single consonant → next onset
            if len(start_cluster) <= 1:
                onset_c = start_cluster
            else:
                split = len(start_cluster) - (2 if _legal_onset2(start_cluster[-2:]) else 1)
                syls[-1].coda = _pick_coda([c[1] for c in start_cluster[:split]])
                onset_c = start_cluster[split:]
        v = phones[k]
        s = Syllable(onset=_pick_onset([c[1] for c in onset_c]),
                     v1=v[1], v2=v[2], long=v[3],
                     onset_letter=onset_c[-1][1] if onset_c else "")
        syls.append(s)
        prev_end = k + 1
    tail = phones[prev_end:]
    syls[-1].coda = _pick_coda([c[1] for c in tail])

    # stress
    n = len(syls)
    prefixes = _DE_UNSTRESSED_PREFIX if lang == "de" else _EN_UNSTRESSED_PREFIX
    primary = 0
    wl = _clean(word)
    if n > 2 and any(wl.startswith(p) for p in prefixes):
        primary = 1
    elif n == 2 and lang == "de" and any(wl.startswith(p) for p in _DE_UNSTRESSED_PREFIX):
        primary = 1
    for k, s in enumerate(syls):
        s.stress = 2 if k == primary else 0 if s.v1 == "@" else 1
        if function_word:
            s.stress = 0 if n == 1 else (1 if k == primary else 0)
    if n == 1 and not function_word:
        syls[0].stress = 2
    syls[0].word_initial = True
    syls[-1].word_final = True
    return syls


def _legal_onset2(pair: list[Phone]) -> bool:
    a, b = pair[0][1], pair[1][1]
    if a in ("s", "sh") and b in ("p", "t", "k", "m", "n", "l", "w", "r"):
        return True
    if a in ("p", "b", "t", "d", "k", "g", "f") and b in ("l", "r", "w"):
        return True
    return False


def _pick_onset(cons: list[str]) -> str:
    if not cons:
        return ""
    best = max(reversed(cons), key=lambda c: _ONSET_PRIO.get(c, 0))
    return ONSET_MAP.get(best, "")


def _pick_coda(cons: list[str]) -> str:
    if not cons:
        return ""
    best = max(cons, key=lambda c: _CODA_PRIO.get(c, 0))
    return CODA_MAP.get(best, "")


def _vowelless(phones: list[Phone]) -> list[Syllable]:
    """Words like "hm", "pst", "brr": a schwa carries the first consonant."""
    cons = [p[1] for p in phones]
    on_set = [cons[0]]
    rest = cons[1:]
    # syllabic sonorant: "mm", "hm" → the m is the hum
    s = Syllable(onset=_pick_onset(on_set), v1="@", coda=_pick_coda(rest),
                 onset_letter=cons[0], stress=2, word_initial=True, word_final=True)
    if not rest and cons[0] in ("m", "n"):
        s.onset = "h"
        s.coda = CODA_MAP[cons[0]]
    return [s]
