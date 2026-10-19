"""Regelbasiertes deutsches Graphem-zu-Phonem-Modul (ohne gelernte Modelle, ohne externe Lexika).

Ablauf pro Wort (``word_to_phonemes``):

1. Ausnahmelexikon (``data/exceptions_de.tsv`` + ``data/foreign_de.tsv``), auch mit flektierten Endungen.
2. Zerlegung: Bindestrich-Teile, Komposita (Wortliste ``data/wordlist_de.tsv`` aus den Trainingstexten),
   unbetonte Präfixe (be-, ge-, ver-, er-, zer-, ent-, emp-).
3. Regeln für ein Morphem: Graphem-Tokenisierung, Silbentrennung (Maximalonset), Betonung (Suffixregeln,
   sonst erste Silbe), Vokalquantität (Gewicht der Konsonantengruppe), Reduktion (ə, ɐ), Auslautverhärtung,
   ich-/ach-Laut, r-Vokalisierung, Glottalverschluss.

Die Rückgabe von ``to_phonemes`` ist eine flache Liste von Symbolen aus ``phonemes.SYMBOLS``: Wörter durch ``<sp>``
getrennt; Interpunktion (``, . ? ! ; : -``) steht direkt hinter dem Wort und **ersetzt** das ``<sp>`` an dieser
Stelle; kein BOS/EOS.
"""
from __future__ import annotations

import math
import re
from functools import lru_cache
from pathlib import Path

from stimme.text import phonemes as P

_DATA = Path(__file__).parent / "data"

_VOWEL_CH = set("aeiouäöüyéèàîôûœæ")


# ====================================================================================================
# Lexika
# ====================================================================================================
def _parse_phon(s: str, where: str = "") -> tuple[str, ...]:
    try:
        return tuple(P.parse_ipa(s))
    except ValueError as exc:  # Lexikonfehler laut melden
        raise ValueError(f"{where}: {exc}") from None


def _fix_r(ph: tuple[str, ...]) -> tuple[str, ...]:
    """Vokalisiertes r: ``ʁ`` nicht vor Vokal (Koda) wird zu ``ɐ`` – einheitliche Konvention mit den Regeln."""
    out = list(ph)
    n = len(out)
    for i, p_ in enumerate(out):
        if p_ != "ʁ":
            continue
        j = i + 1
        while j < n and out[j] in ("ˈ", "ˌ"):
            j += 1
        if j >= n or (out[j] not in P.VOWELS and out[j] != "j"):
            out[i] = "ɐ"
    return tuple(out)


@lru_cache(maxsize=1)
def _lexicon() -> dict[str, tuple[str, ...]]:
    lex: dict[str, tuple[str, ...]] = {}
    for fname in ("exceptions_de.tsv", "foreign_de.tsv"):
        path = _DATA / fname
        if not path.exists():
            continue
        for ln, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            cols = line.split("\t")
            if len(cols) < 2:
                continue
            word = cols[0].strip()  # Schlüssel mit Großbuchstaben sind groß-/kleinschreibungsabhängig
            lex[word] = _fix_r(_parse_phon(cols[1].strip(), f"{fname}:{ln}"))
    # Inhaltswörter ohne Betonungsmarke bekommen die Hauptbetonung auf der ersten Silbe
    fw = _function_words()
    for word, ph in list(lex.items()):
        if word not in fw and "ˈ" not in ph and "ˌ" not in ph and P.SP_TOKEN not in ph \
                and sum(1 for x in ph if x in P.VOWELS) >= 1:
            lex[word] = tuple(_with_stress(list(ph)))
    return lex


@lru_cache(maxsize=1)
def _vocab() -> dict[str, int]:
    path = _DATA / "wordlist_de.tsv"
    vocab: dict[str, int] = {}
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            if not line or line[0] == "#":
                continue
            w, _, c = line.partition("\t")
            vocab[w] = int(c) if c else 1
    return vocab


@lru_cache(maxsize=1)
def _function_words() -> frozenset[str]:
    path = _DATA / "function_words_de.txt"
    if not path.exists():
        return frozenset()
    return frozenset(
        ln.strip().lower() for ln in path.read_text(encoding="utf-8").splitlines() if ln.strip() and not ln.startswith("#"))


@lru_cache(maxsize=1)
def _max_count() -> int:
    v = _vocab()
    return max(v.values()) if v else 1


def reload_lexicon() -> None:
    """Lexika neu einlesen (nach Änderung der TSV-Dateien, z. B. in Tests)."""
    _lexicon.cache_clear()
    _vocab.cache_clear()
    _max_count.cache_clear()
    _function_words.cache_clear()
    _decompound.cache_clear()
    word_to_phonemes.cache_clear()


# ====================================================================================================
# Graphem-Tokenisierung
# ====================================================================================================
class U:
    """Graphemeinheit: Vokal (V), Konsonant (C) oder stummes h (H)."""

    __slots__ = ("k", "g", "pos", "w", "long", "glide")

    def __init__(self, k: str, g: str, pos: int, w: int = 1):
        self.k = k
        self.g = g
        self.pos = pos
        self.w = w          # Gewicht für die Vokalquantität (Konsonanten)
        self.long = False   # Vokal erzwungen lang (ie, aa, Dehnungs-h ...)
        self.glide = False  # i vor Vokal (ion, ium ...): j + Vokal

    def __repr__(self) -> str:  # pragma: no cover - Debug
        return f"{self.k}:{self.g}"


_FOLD = {"š": "sch", "č": "tsch", "ž": "ʒ", "ç": "ss", "ñ": "nj", "ł": "l", "đ": "d", "ć": "tsch", "ś": "sch",
         "ź": "ʒ", "ń": "n", "ř": "rsch", "ø": "ö", "å": "o", "æ": "ä", "œ": "ö", "ÿ": "i", "î": "i", "ï": "i",
         "í": "i", "ô": "o", "ó": "o", "ò": "o", "û": "u", "ú": "u", "ù": "u", "à": "a", "â": "a", "á": "a",
         "ê": "è", "ë": "e", "ő": "ö", "ű": "ü", "ă": "a", "ş": "sch", "ğ": "g", "ı": "i", "ý": "i", "ě": "e",
         "ę": "e", "ą": "a", "ů": "u", "ť": "t", "ď": "d", "ň": "n", "ľ": "l", "š": "sch"}
_V_DIGRAPHS = ("aa", "ee", "oo", "ie", "ei", "ai", "ey", "ay", "eu", "äu", "au", "ou", "oy")
_C_DIGRAPHS4 = ("tsch", "dsch")
_C_DIGRAPHS2 = ("ch", "ck", "ph", "pf", "qu", "th", "tz", "dt", "ng", "ss", "rh", "bb", "dd", "ff", "gg", "kk", "ll",
                "mm", "nn", "pp", "rr", "tt", "zz")
_HEAVY_W = {"ch": 2, "ck": 2, "pf": 2, "qu": 2, "tz": 2, "dt": 2, "ng": 2, "ss": 2, "sch": 2, "tsch": 2, "dsch": 2,
            "chs": 3, "x": 2}
_GLIDE_RE = {"ion": "io", "ial": "ia", "ium": "iu", "ius": "iu"}
_STRESSED_IE = ("gie", "phie", "fie", "thie", "pie", "nie", "rie", "sie", "zie", "mie", "kratie", "bie", "xie")


def _tokenize(w: str) -> list[U]:
    units: list[U] = []
    i, n = 0, len(w)
    while i < n:
        c = w[i]
        if c == "y" and i == 0 and i + 1 < n and w[i + 1] in "aeiouäöü":
            units.append(U("C", "y", i, 1))  # Yoga, Yacht: j
            i += 1
            continue
        if c in _VOWEL_CH:
            two = w[i:i + 2]
            # j-Gleitlaut: tion, lion, ium ...
            if c == "i" and units and units[-1].k == "C":
                tri = w[i:i + 3]
                if tri in _GLIDE_RE:
                    u = U("V", _GLIDE_RE[tri], i)
                    u.glide = True
                    units.append(u)
                    i += 2
                    continue
                if w[i:i + 3] == "ien" and i + 3 == n and n >= 5 and any(x.k == "V" for x in units):
                    u = U("V", "ie", i)
                    u.glide = True
                    units.append(u)
                    i += 2
                    continue
                if two == "ie" and i + 2 == n and n >= 5 and any(x.k == "V" for x in units) \
                        and not w.endswith(_STRESSED_IE):
                    u = U("V", "ie", i)
                    u.glide = True
                    units.append(u)
                    i += 2
                    continue
            if two == "ee" and w[i:i + 3] == "een" and i + 3 == n and units:
                u = U("V", "ee", i)
                u.long = True
                units.append(u)
                units.append(U("V", "e", i + 1))
                i += 2
                continue
            if two in _V_DIGRAPHS:
                u = U("V", two, i)
                if two in ("aa", "ee", "oo", "ie"):
                    u.long = True
                units.append(u)
                i += 2
                continue
            units.append(U("V", c, i))
            i += 1
            continue
        if c == "h":
            if units and units[-1].k == "V" and i > 0 and not w.startswith(("heit", "haft", "heim"), i):
                units[-1].long = True
                units.append(U("H", "h", i, 0))
            else:
                units.append(U("C", "h", i, 1))
            i += 1
            continue
        if c == "ʒ":
            units.append(U("C", "ʒ", i, 1))
            i += 1
            continue
        if not c.isalpha():
            i += 1
            continue
        four, three, two = w[i:i + 4], w[i:i + 3], w[i:i + 2]
        if four in _C_DIGRAPHS4 and (four != "tsch" or not units or units[-1].k == "V"):
            units.append(U("C", four, i, _HEAVY_W[four]))
            i += 4
        elif three == "chs" and units and units[-1].k == "V":
            units.append(U("C", "chs", i, 3))
            i += 3
        elif three == "sch":
            units.append(U("C", "sch", i, 2))
            i += 3
        elif two == "rh" and i > 0:
            units.append(U("C", "r", i, 1))
            i += 1
        elif two in _C_DIGRAPHS2:
            w_ = _HEAVY_W.get(two, 2 if two[0] == two[1] else 1)
            units.append(U("C", two, i, w_))
            i += 2
        elif c == "x":
            units.append(U("C", "x", i, 2))
            i += 1
        else:
            units.append(U("C", c, i, 1))
            i += 1
    return units


# ====================================================================================================
# Silbentrennung
# ====================================================================================================
_ONSET2 = {("p", "l"), ("b", "l"), ("f", "l"), ("k", "l"), ("g", "l"), ("p", "r"), ("b", "r"), ("t", "r"), ("d", "r"),
           ("f", "r"), ("k", "r"), ("g", "r"), ("s", "p"), ("s", "t"), ("s", "k"), ("s", "l"), ("s", "m"), ("s", "n"),
           ("s", "w"), ("k", "n"), ("g", "n"), ("p", "s"), ("z", "w"), ("t", "w"), ("sch", "l"), ("sch", "m"),
           ("sch", "n"), ("sch", "r"), ("sch", "w"), ("pf", "l"), ("pf", "r"), ("ch", "r"), ("ch", "l"), ("th", "r"),
           ("ph", "r"), ("ph", "l"), ("c", "r"), ("c", "l"), ("v", "r"), ("v", "l"), ("qu", "l"), ("k", "w"),
           ("k", "v"), ("s", "z"), ("s", "c"), ("c", "k"), ("d", "w"), ("g", "w"), ("t", "s")}
_ONSET3 = {("s", "t", "r"), ("s", "p", "r"), ("s", "p", "l"), ("s", "k", "r"), ("s", "k", "l"), ("s", "t", "l")}


class Syl:
    __slots__ = ("onset", "nuc", "coda", "wt", "init", "hiatus", "cluster")

    def __init__(self) -> None:
        self.onset: list[U] = []
        self.nuc: U | None = None
        self.coda: list[U] = []
        self.wt = 0          # Gewicht der folgenden Konsonantengruppe
        self.cluster: list[U] = []  # alle Konsonanten bis zum nächsten Vokal
        self.init = False    # erste Silbe des Morphems
        self.hiatus = False  # direkt hinter einem anderen Vokal


def _legal_onset(cc: list[U]) -> bool:
    if len(cc) == 1:
        return True
    names = tuple(u.g for u in cc)
    if len(cc) == 2:
        return names in _ONSET2
    if len(cc) == 3:
        return names in _ONSET3
    return False


def _syllabify(units: list[U]) -> list[Syl]:
    nuclei = [i for i, u in enumerate(units) if u.k == "V"]
    if not nuclei:
        return []
    sylls: list[Syl] = []
    for ni, idx in enumerate(nuclei):
        s = Syl()
        s.nuc = units[idx]
        sylls.append(s)
    # Anlaut
    first = nuclei[0]
    sylls[0].onset = [u for u in units[:first] if u.k == "C"]
    sylls[0].init = True
    for k in range(len(nuclei)):
        i = nuclei[k]
        j = nuclei[k + 1] if k + 1 < len(nuclei) else len(units)
        between = units[i + 1:j]
        cc = [u for u in between if u.k == "C"]
        sylls[k].cluster = cc
        names = [u.g for u in cc]
        if names in (["g", "t"], ["b", "t"], ["g", "d"], ["g", "s", "t"], ["b", "s", "t"], ["g", "s"]):
            sylls[k].wt = 1  # sagte, lebt, Jagd: Stamm mit langem Vokal + Endung
        else:
            sylls[k].wt = sum(u.w for u in cc)
        if k + 1 == len(nuclei):
            sylls[k].coda = cc
            continue
        if not cc:
            sylls[k + 1].hiatus = True
            continue
        split = len(cc) - 1
        for t in range(len(cc)):
            if _legal_onset(cc[t:]):
                split = t
                break
        # Doppelkonsonant/ck/tz: gehört zur nächsten Silbe als Onset (ein Phonem), zählt aber im Gewicht
        sylls[k].coda = cc[:split]
        sylls[k + 1].onset = cc[split:]
    return sylls


# ====================================================================================================
# Betonungsregeln (Suffixe)  -> Gruppe "s" markiert den betonten Vokal
# ====================================================================================================
_C = "[^aeiouäöüy]"
_STRESS_RULES: list[tuple[re.Pattern, int]] = [
    (re.compile(rf"{_C}(?P<s>io)n(?:en|s)?$"), 2),
    (re.compile(r"t(?P<s>ä)t(?:en)?$"), 2),
    (re.compile(r"(?P<s>ie)r(?:en|e|es|er|em|t|te|ten|tet|st|end|ung|ungen)?$"), 2),
    (re.compile(r"(?P<s>ei)(?:en)?$"), 2),
    (re.compile(r"(?P<s>ee)n?$"), 2),
    (re.compile(r"(?:g|ph|f|th|p|n|r|s|z|m|b|x|krat)(?P<s>ie)$"), 2),
    (re.compile(rf"{_C}(?P<s>u)r(?:en)?$"), 2),
    (re.compile(r"(?P<s>e)ll(?:e|en|er|es|em)?$"), 2),
    (re.compile(rf"{_C}(?P<s>i)st(?:en|e|in|innen)?$"), 3),
    (re.compile(rf"{_C}(?P<s>e)nt(?:en|e|er|s)?$"), 2),
    (re.compile(rf"{_C}(?P<s>a)nt(?:en|e|er|s)?$"), 2),
    (re.compile(rf"{_C}(?P<s>a)t(?:en|e|es)?$"), 2),
    (re.compile(r"(?P<s>i)smus$"), 3),
    (re.compile(rf"{_C}(?P<s>ö)s(?:e|en|er|es)?$"), 2),
    (re.compile(rf"{_C}(?P<s>i)v(?:e|en|er|es|em)?$"), 2),
    (re.compile(rf"{_C}(?P<s>a)l(?:e|en|er|es|em)?$"), 2),
    (re.compile(r"[^aeiouäöüyb](?P<s>[aä])r(?:e|en|er|es)?$"), 2),
    (re.compile(rf"{_C}(?P<s>o)n(?:e|en)$"), 3),
    (re.compile(rf"{_C}(?P<s>ä)n$"), 2),
    (re.compile(r"(?P<s>eu)r(?:e|en)?$"), 2),
    (re.compile(rf"{_C}(?P<s>i)n(?:e|en)$"), 3),
    (re.compile(r"(?P<s>o)s(?:e|en)$"), 3),
    (re.compile(r"(?P<s>e)tt(?:e|en)$"), 3),
    (re.compile(r"(?P<s>e)ss(?:e|en)$"), 3),
    (re.compile(rf"{_C}(?P<s>a)nz(?:en)?$"), 2),
    (re.compile(rf"{_C}(?P<s>i)nz(?:en)?$"), 2),
    (re.compile(rf"{_C}(?P<s>e)nz(?:en)?$"), 2),
    (re.compile(r"(?P<s>a)d(?:e|en)$"), 3),
]


def _char_to_syll(sylls: list[Syl], idx: int, text: str = "") -> int | None:
    """Silbe, deren Vokalgrapheme den Buchstaben ``idx`` abdeckt. Mit ``text`` muss die Übereinstimmung am Graphemende
    liegen (``ie`` in „feier“ liegt quer zu ``ei`` + ``er`` und zählt nicht)."""
    for si, s in enumerate(sylls):
        u = s.nuc
        assert u is not None
        if u.pos <= idx < u.pos + len(u.g):
            if text and not (idx == u.pos or (u.g.endswith(text) and idx + len(text) == u.pos + len(u.g))):
                return None
            return si
    return None


def _pick_stress(word: str, sylls: list[Syl]) -> int:
    n = len(sylls)
    if n <= 1:
        return 0
    for rx, minsyl in _STRESS_RULES:
        if n < minsyl:
            continue
        m = rx.search(word)
        if m:
            si = _char_to_syll(sylls, m.start("s"), m.group("s"))
            if si is not None:
                return si
    # -isch: Silbe vor der -isch-Silbe (politisch, elektrisch), nicht bei -erisch
    m_isch = re.search(r"isch(?:e|en|er|es|em)?$", word)
    if m_isch and n >= 3 and not re.search(r"erisch(?:e|en|er|es|em)?$", word):
        si = _char_to_syll(sylls, m_isch.start())
        if si is not None and si >= 1:
            return si - 1
    # -ik / -ien / -ium : Gleitlaut-Silbe oder Fremdwort-Suffix
    if n >= 3 and re.search(r"ik(?:en|er)?$", word):
        for si in range(n - 1, -1, -1):
            u = sylls[si].nuc
            assert u is not None
            if word.endswith("ik") and u.g == "i" and si == n - 1:
                return max(0, si - 1)
    last = sylls[-1].nuc
    assert last is not None
    if last.glide and last.g in ("ie", "iu") and n >= 2:
        return max(0, n - 2)
    return 0


# ====================================================================================================
# Phonemzuordnung
# ====================================================================================================
_VOICELESS = {"p", "t", "k", "f", "s", "ʃ", "ç", "x", "pf", "ts", "tʃ"}
_STRESSED_LONG = {"a": "aː", "e": "eː", "i": "iː", "o": "oː", "u": "uː", "ä": "ɛː", "ö": "øː", "ü": "yː", "y": "yː",
                  "aa": "aː", "ee": "eː", "oo": "oː", "ie": "iː", "é": "eː", "è": "ɛː", "ou": "uː"}
_STRESSED_SHORT = {"a": "a", "e": "ɛ", "i": "ɪ", "o": "ɔ", "u": "ʊ", "ä": "ɛ", "ö": "œ", "ü": "ʏ", "y": "ʏ",
                   "aa": "a", "ee": "ɛ", "oo": "ɔ", "ie": "iː", "é": "e", "è": "ɛ", "ou": "ʊ"}
_UNSTRESSED_OPEN = {"a": "a", "e": "e", "i": "i", "o": "o", "u": "u", "ä": "ɛ", "ö": "ø", "ü": "y", "y": "y", "é": "e",
                    "è": "ɛ", "ou": "u"}
_UNSTRESSED_CLOSED = {"a": "a", "e": "ɛ", "i": "ɪ", "o": "ɔ", "u": "ʊ", "ä": "ɛ", "ö": "œ", "ü": "ʏ", "y": "ʏ",
                      "é": "e", "è": "ɛ", "ou": "ʊ"}
_DIPH = {"ei": "aɪ", "ai": "aɪ", "ey": "aɪ", "ay": "aɪ", "eu": "ɔʏ", "äu": "ɔʏ", "au": "aʊ", "oy": "ɔʏ"}
_AMBI = {"bb", "dd", "ff", "gg", "kk", "ll", "mm", "nn", "pp", "rr", "tt", "zz", "ss", "ck", "tz", "ng", "ch", "sch", "x"}
_NATIVE_V_INIT = ("vor", "ver", "vie", "voll", "von", "vol", "vat", "vet", "vei", "vög", "völ", "vorn")


def _vowel_ph(u: U, stressed: bool, long_: bool, closed: bool, post_tonic: bool, final: bool) -> list[str]:
    g = u.g
    if g in _DIPH:
        return [_DIPH[g]]
    if u.glide:
        base = {"io": "o", "ia": "a", "iu": "u", "ie": "e"}[g]
        if g == "ie":
            return ["j", "ə"]
        if stressed:
            v = _STRESSED_LONG[base] if long_ else _STRESSED_SHORT[base]
        else:
            v = {"o": "o", "a": "a", "u": "ʊ"}.get(base, "a") if not closed else {"o": "ɔ", "a": "a", "u": "ʊ"}.get(base, "a")
        return ["j", v]
    if stressed:
        return [_STRESSED_LONG[g] if long_ else _STRESSED_SHORT[g]]
    if g == "e":
        if final or post_tonic:
            return ["ə"]
        return ["e"] if not closed else ["ɛ"]
    if g in ("aa", "ee", "oo", "ie"):
        return [_STRESSED_LONG[g]]
    if g == "y" and final:
        return ["i"]
    return [(_UNSTRESSED_CLOSED if closed else _UNSTRESSED_OPEN).get(g, "a")]


def _cons_ph(u: U, units: list[U], idx: int, init: bool, final_cons: bool, prev_ph: str | None,
             nxt: U | None) -> list[str]:
    g = u.g
    if g in ("b", "d", "f", "j", "k", "l", "m", "p", "t", "n"):
        if g == "n" and nxt is not None and nxt.g in ("k", "ck") and nxt.k == "C":
            return ["ŋ"]
        if g == "t" and nxt is not None and nxt.k == "V" and nxt.glide:
            return ["ts"]
        return [g]
    if g in ("bb", "dd", "ff", "kk", "ll", "mm", "nn", "pp", "tt"):
        return [g[0]]
    if g == "gg":
        return ["g"]
    if g == "g":
        return ["g"]
    if g == "rr" or g == "r" or g == "rh":
        return ["ʁ"]
    if g == "h":
        return ["h"]
    if g == "s":
        if nxt is not None and nxt.k == "V":
            if prev_ph is not None and prev_ph in _VOICELESS:
                return ["s"]
            return ["z"]
        if init and nxt is not None and nxt.g in ("p", "t"):
            return ["ʃ"]
        return ["s"]
    if g in ("ss", "ß"):
        return ["s"]
    if g in ("z", "tz", "zz"):
        return ["ts"]
    if g == "x":
        return ["k", "s"]
    if g == "chs":
        return ["k", "s"]
    if g == "ck":
        return ["k"]
    if g == "c":
        if nxt is not None and nxt.k == "V" and nxt.g[0] in "eiyäöé":
            return ["ts"]
        return ["k"]
    if g == "ch":
        if init:
            if nxt is not None and nxt.k == "V" and nxt.g[0] in "eiäöüyé":
                return ["ç"]
            return ["k"]
        # nach Vokal: ach-Laut hinter a, o, u, au
        j = idx - 1
        while j >= 0 and units[j].k == "H":
            j -= 1
        if j >= 0 and units[j].k == "V" and units[j].g in ("a", "o", "u", "au", "aa", "oo", "ou"):
            return ["x"]
        return ["ç"]
    if g == "sch":
        return ["ʃ"]
    if g == "tsch":
        return ["tʃ"]
    if g == "dsch":
        return ["dʒ"]
    if g == "ph":
        return ["f"]
    if g == "pf":
        return ["pf"]
    if g == "th":
        return ["t"]
    if g == "dt":
        return ["t"]
    if g == "ng":
        return ["ŋ"]
    if g == "qu":
        return ["k", "v"]
    if g == "q":
        return ["k"]
    if g == "w":
        return ["v"]
    if g == "v":
        if final_cons:
            return ["f"]
        if init and (nxt is not None):
            # nativer Wortanfang: vor-, ver-, vie- ... -> f
            word = "".join(x.g for x in units[idx:idx + 4])
            if word.startswith(_NATIVE_V_INIT):
                return ["f"]
        return ["v"]
    if g == "y":
        return ["j"]
    if g == "ʒ":
        return ["ʒ"]
    return []


_DEVOICE = {"b": "p", "d": "t", "g": "k", "v": "f", "ʒ": "ʃ", "dʒ": "tʃ", "z": "s"}


_OLD_SS = re.compile(r"(?<![aeiouäöüy])([aeiouäöü])ß(?=$|t|e)")


def _old_spelling(w: str) -> str:
    """Alte Rechtschreibung (muß, wußte, schloß, gewiß): ß nach kurzem Vokal wie ss behandeln."""
    if "ß" in w and _OLD_SS.search(w):
        v = _vocab()
        new = w.replace("ß", "ss")
        if v.get(w, 0) >= 3 and v.get(new, 0) >= 3:  # beide Schreibungen belegt: alte Rechtschreibung
            return new
    return w


def _rules_word(w: str, *, init: bool = True, stress_default: bool = True) -> list[str]:
    """Regelbasierte Aussprache eines Morphems (Kleinbuchstaben). Enthält ˈ vor der betonten Silbe."""
    w = _old_spelling(w)
    for a, b in _FOLD.items():
        if a in w:
            w = w.replace(a, b)
    units = _tokenize(w)
    sylls = _syllabify(units)
    if not sylls:
        # keine Vokale: Konsonanten einzeln (Kürzel wie "hm", "pst")
        out: list[str] = []
        for i, u in enumerate(units):
            out.extend(_cons_ph(u, units, i, i == 0, i == len(units) - 1, out[-1] if out else None,
                                units[i + 1] if i + 1 < len(units) else None))
        return out
    stress_idx = _pick_stress(w, sylls) if stress_default else -1
    n = len(sylls)
    out: list[str] = []
    prev_ph: str | None = None
    for si, s in enumerate(sylls):
        u = s.nuc
        assert u is not None
        stressed = si == stress_idx
        final_syl = si == n - 1
        post_tonic = stress_idx >= 0 and si > stress_idx
        # Onset
        onset_ph: list[str] = []
        for oi, ou in enumerate(s.onset):
            idx = units.index(ou)
            nxt = s.onset[oi + 1] if oi + 1 < len(s.onset) else u
            ph = _cons_ph(ou, units, idx, init and si == 0 and oi == 0, False, onset_ph[-1] if onset_ph else prev_ph, nxt)
            onset_ph.extend(ph)
        # Quantität
        closed = bool(s.coda) or (not final_syl and bool(sylls[si + 1].onset) and (
            sylls[si + 1].onset[0].g in _AMBI or (u.g == "i" and sylls[si + 1].onset[0].g == "g")))
        wt = s.wt
        long_ = False
        if stressed:
            long_ = u.long or u.g in ("ie",)
            if not long_:
                if wt == 0:
                    long_ = True
                elif wt == 1:
                    long_ = True
                elif u.g == "u" and s.cluster and s.cluster[0].g == "ch":
                    # uch: lang (Buch, Tuch, suchen, suchte); Sucht/Frucht kurz
                    long_ = len(s.cluster) == 1 or (len(s.cluster) == 2 and s.cluster[1].g == "t" and not final_syl)
        vph = _vowel_ph(u, stressed, long_, closed, post_tonic, final_syl)
        if not stressed and final_syl and u.g == "o" and len(s.coda) == 1 and s.coda[0].g == "r" and n >= 2:
            vph = ["oː"]  # Doktor, Motor, Pastor, Rektor
        # Silbe zusammensetzen
        syl_ph: list[str] = []
        if s.init and init and not onset_ph and si == 0:
            syl_ph.append("ʔ")
        elif s.hiatus and not onset_ph and stressed:
            syl_ph.append("ʔ")
        syl_ph.extend(onset_ph)
        syl_ph.extend(vph)
        # Koda
        coda_units = list(s.coda)
        for ci, cu in enumerate(coda_units):
            idx = units.index(cu)
            nxt = coda_units[ci + 1] if ci + 1 < len(coda_units) else (sylls[si + 1].onset[0] if si + 1 < n and sylls[si + 1].onset else (sylls[si + 1].nuc if si + 1 < n else None))
            if cu.g in ("r", "rr", "rh"):
                # r-Vokalisierung in der Koda
                if vph and vph[-1] == "ə" and not stressed and cu.g == "r":
                    syl_ph[-1] = "ɐ"
                else:
                    syl_ph.append("ɐ")
                continue
            ph = _cons_ph(cu, units, idx, False, ci == len(coda_units) - 1 and final_syl, syl_ph[-1] if syl_ph else None, nxt)
            for p_ in ph:
                syl_ph.append(_DEVOICE.get(p_, p_))
        # -ig: ɪç
        if (not stressed and u.g == "i" and s.coda and s.coda[0].g == "g"):
            gi = [i for i, p_ in enumerate(syl_ph) if p_ == "k"]
            if gi:
                syl_ph[gi[0]] = "ç"
            vi = [i for i, p_ in enumerate(syl_ph) if p_ in ("ɪ", "i")]
            if vi:
                syl_ph[vi[-1]] = "ɪ"
        if stressed:
            out.append("ˈ")
        out.extend(syl_ph)
        if syl_ph:
            prev_ph = syl_ph[-1]
    # t + s -> ts (innerhalb des Morphems)
    merged: list[str] = []
    for p_ in out:
        if p_ == "s" and merged and merged[-1] == "t":
            merged[-1] = "ts"
        else:
            merged.append(p_)
    return merged


# ====================================================================================================
# Wort-Ebene
# ====================================================================================================
_INFL = (("ern", ("ɐ", "n")), ("en", ("ə", "n")), ("er", ("ɐ",)), ("es", ("ə", "s")), ("em", ("ə", "m")),
         ("ten", ("t", "ə", "n")), ("te", ("t", "ə")), ("st", ("s", "t")), ("e", ("ə",)), ("n", ("n",)), ("s", ("s",)),
         ("t", ("t",)))

_LETTER_PH = {"a": ("aː",), "b": ("b", "eː"), "c": ("ts", "eː"), "d": ("d", "eː"), "e": ("eː",), "f": ("ɛ", "f"),
              "g": ("g", "eː"), "h": ("h", "aː"), "i": ("iː",), "j": ("j", "ɔ", "t"), "k": ("k", "aː"), "l": ("ɛ", "l"),
              "m": ("ɛ", "m"), "n": ("ɛ", "n"), "o": ("oː",), "p": ("p", "eː"), "q": ("k", "uː"), "r": ("ɛ", "ɐ"),
              "s": ("ɛ", "s"), "t": ("t", "eː"), "u": ("uː",), "v": ("f", "aʊ"), "w": ("v", "eː"),
              "x": ("ɪ", "k", "s"), "y": ("ʏ", "p", "s", "i", "l", "ɔ", "n"), "z": ("ts", "ɛ", "t"), "ä": ("ɛː",),
              "ö": ("øː",), "ü": ("yː",)}


def spell_letters(token: str) -> list[str]:
    """Buchstabiert ein Akronym: ``BMW`` -> be em we (Phoneme, Wortgrenze ``<sp>`` zwischen den Buchstaben)."""
    out: list[str] = []
    letters = [c for c in token.lower() if c in _LETTER_PH]
    for i, c in enumerate(letters):
        ph = list(_LETTER_PH[c])
        if ph[0] in P.VOWELS or ph[0] == "ʔ":
            ph.insert(0, "ʔ")
        if i == len(letters) - 1:
            ph.insert(0, "ˈ")
        out.extend(ph)
        if i != len(letters) - 1:
            out.append(P.SP_TOKEN)
    return out


@lru_cache(maxsize=200_000)
def word_to_phonemes(word: str) -> tuple[str, ...]:
    """Aussprache eines einzelnen Wortes (ohne Pausen); Cache-fähig."""
    lex = _lexicon()
    if word in lex and word != word.lower():  # Lexikoneintrag mit Großbuchstaben: nur bei exakt gleicher Schreibung
        return lex[word]
    w = word.lower().replace("'", "").replace("’", "")
    if w in lex:
        return lex[w]
    if w in _function_words():
        ph = list(_word_rules(w))
        if ph and ph[0] == "ˈ":
            ph = ph[1:]
        elif len(ph) > 1 and ph[0] == "ʔ" and ph[1] == "ˈ":
            ph = [ph[0]] + ph[2:]
        elif len(ph) > 2 and ph[0] in P.CONSONANTS and ph[1] in P.CONSONANTS and ph[2] == "ˈ":
            ph = ph[:2] + ph[3:]
        return tuple(ph)
    if len(w) == 1 and w.isalpha():
        return tuple(spell_letters(w))
    if len(w) >= 2 and w.isalpha() and not any(c in "aeiouäöüyéèà" for c in w):
        return tuple(spell_letters(w))
    if "-" in w:
        parts = [p_ for p_ in w.split("-") if p_]
        out: list[str] = []
        for i, part in enumerate(parts):
            ph = list(word_to_phonemes(part))
            if i > 0:
                ph = [("ˌ" if p_ == "ˈ" else p_) for p_ in ph]
            out.extend(ph)
        return tuple(out)
    return tuple(_word_rules(w))


# ---- unbetonte Präfixe -------------------------------------------------------------------------------
_PREFIX_PH = {"ver": ("f", "ɛ", "ɐ"), "zer": ("ts", "ɛ", "ɐ"), "ent": ("ʔ", "ɛ", "n", "t"), "emp": ("ʔ", "ɛ", "m", "p"),
              "be": ("b", "ə"), "ge": ("g", "ə"), "er": ("ʔ", "ɛ", "ɐ")}
_PREFIX_ORDER = ("ver", "zer", "ent", "emp", "be", "ge", "er")
_VOW = "aeiouäöüy"
_LEGAL_START_CLUSTERS = {"bl", "br", "dr", "fl", "fr", "gl", "gr", "kl", "kn", "kr", "pl", "pr", "ps", "sc", "sch", "schl",
                         "schm", "schn", "schr", "schw", "sk", "sl", "sm", "sn", "sp", "spr", "st", "str", "sw", "tr",
                         "tw", "zw", "pf", "qu", "gn", "ch", "th", "ph", "pfl", "pfr", "chr", "ß"}


def _syllables_of(s: str) -> int:
    return len(re.findall(r"(?:aa|ee|oo|ie|ei|ai|eu|äu|au|[aeiouäöüy])", s))


def _plausible_rest(rest: str) -> bool:
    """Stellt die Frage: kann ``rest`` hinter einem Präfix ein Wortstamm sein (Anlaut, Vokal, Bekanntheit)."""
    if len(rest) < 3 or not any(c in _VOW for c in rest):
        return False
    # Anlaut: Vokal oder legaler Konsonantenanlaut + Vokal
    m = re.match(r"([^aeiouäöüy]*)", rest)
    cl = m.group(1)
    if cl and len(cl) > 1 and cl not in _LEGAL_START_CLUSTERS:
        return False
    if cl and len(cl) == 1 and cl in "ß":
        return False
    return True


def _known(rest: str) -> bool:
    v = _vocab()
    if v.get(rest, 0) >= 2:
        return True
    for suf in ("en", "e", "er", "es", "n", "s", "t", "te", "ten", "st", "ung", "ungen", "lich", "ig", "end"):
        if rest.endswith(suf) and len(rest) - len(suf) >= 3 and v.get(rest[:-len(suf)], 0) >= 2:
            return True
    if len(rest) >= 4 and (v.get(rest + "e", 0) >= 3 or v.get(rest + "en", 0) >= 3):
        return True
    for suf in ("en", "e", "t", "te", "ten"):  # Verbstamm + Endung (ge-mach-t)
        if rest.endswith(suf) and len(rest) > len(suf) + 2:
            stem = rest[:-len(suf)]
            for inf in (stem + "en", stem + "n"):
                if v.get(inf, 0) >= 2:
                    return True
    return False


def _strong_known(rest: str) -> bool:
    """Reststück ist ein häufiges Wort (auch flektiert): dann hat die Präfix-Analyse Vorrang vor dem Kompositum."""
    v = _vocab()
    if v.get(rest, 0) >= 10:
        return True
    for suf in ("en", "e", "er", "es", "n", "s", "t", "te", "ten", "st", "ung", "ungen"):
        if rest.endswith(suf) and len(rest) - len(suf) >= 3 and v.get(rest[:-len(suf)], 0) >= 10:
            return True
    return False


def _unstressed_prefix(w: str) -> str | None:
    for pre in _PREFIX_ORDER:
        if not w.startswith(pre) or len(w) < len(pre) + 3:
            continue
        rest = w[len(pre):]
        if pre in ("be", "ge") and rest[0] in "iu" and (rest[0] == "i" or not _known(rest)):
            continue  # ei/eu-Digraph: Beitrag, Geist, Beute ...
        if not _plausible_rest(rest):
            continue
        if rest.startswith("ch") and _vocab().get(rest, 0) < 20:
            continue  # be|cher, ge|chen ...: kein Präfix
        if pre in ("be", "ge", "er") and (rest in _function_words() or (len(rest) <= 3 and _vocab().get(rest, 0) < 30)):
            continue  # er|den, be|ten
        if pre in ("ver", "zer", "ent"):
            if pre == "ent" and rest.startswith(("e", "i")) and not _known(rest):
                continue
            return pre
        if _known(rest) or (len(rest) >= 6 and _syllables_of(rest) >= 2):
            return pre
        if pre == "ge" and len(rest) >= 4 and rest[0] in "bdfghklmnprstvwz" and _syllables_of(rest) >= 1 and not _lexicon().get(w):
            # ge-Wörter mit Reststück, das selbst kein Wort ist (Gespräch, Gemüse) – plausibel, wenn Silbenstruktur passt
            return pre
    return None


# ---- Komposita ------------------------------------------------------------------------------------
_LINKS = ("", "s", "es", "n", "en", "e", "er", "ens", "ns")
_NO_PART = {"und", "der", "die", "das", "den", "dem", "des", "ein", "eine", "einen", "einem", "einer", "eines", "ich",
            "sie", "wir", "ihr", "ihm", "ihn", "mir", "mich", "dir", "dich", "uns", "euch", "ist", "war", "hat", "sind",
            "wird", "kann", "auch", "noch", "nur", "aber", "wenn", "dass", "daß", "mit", "von", "für", "auf", "aus",
            "bei", "nach", "vor", "zum", "zur", "wie", "als", "was", "wer", "wen", "wem", "man", "bis", "ohne", "sich",
            "sein", "seine", "ihre", "mein", "dein", "nicht", "kein", "doch", "dann", "denn", "also", "eben", "oder",
            "hier", "dort", "weil", "über", "unter", "zwischen", "durch", "gegen", "ver", "ent", "gen", "ten", "ern",
            "ung", "lich", "isch", "keit", "heit", "ter", "der", "ler", "ner", "men", "sen", "ren", "gen", "ben", "len",
            "ber", "ger", "ist"}
_SUFFIX_SPLIT_RE = re.compile(r"^(.+?[aeiouäöüy]\w*?)(bar|sam|los)(e|en|er|es|em|keit|keiten)?$")
_NO_SPLIT_RE = re.compile(r"[aeiouyä]tisch(?:e|en|er|es|em)?$|[aeiou]tät(?:en)?$")
_PART_END = set("aeiouäöüybdfghklmnprstxzß")
_SUFFIX_PARTS = {"bar", "sam", "los", "weise", "haft", "voll", "reich", "arm", "frei", "fähig", "mäßig", "artig", "förmig",
                 "gemäß", "wert", "würdig", "zeit", "tag", "mal", "land", "stadt", "haus", "werk", "schaft", "heit", "keit",
                 "lich", "mann", "frau", "kind", "stück", "stelle", "platz", "straße", "weg", "buch", "bild", "wasser"}
_SHORT_PREFIXES = ("un", "an", "ab", "zu", "um")
_SEP_PREFIXES = ("an", "ab", "auf", "aus", "bei", "ein", "mit", "nach", "vor", "zu", "um", "hin", "her", "weg", "fort",
                 "los", "hoch", "nieder", "wieder", "zurück", "voran", "vorbei", "heraus", "herein", "hinaus", "hinein",
                 "herab", "herauf", "zusammen", "zwischen", "durch", "über", "unter", "dar", "empor", "gegen", "voraus",
                 "umher", "weiter", "frei", "fest", "voll", "teil", "statt", "heim", "dabei", "dafür", "dagegen",
                 "dazu", "davon", "daran", "darauf", "darin", "darum", "dadurch", "damit", "danach", "zuvor", "zurecht")
_SEP_STRESS_OK = {"an", "ab", "auf", "aus", "bei", "ein", "mit", "nach", "vor", "zu", "hin", "her", "weg", "fort", "los",
                  "hoch", "nieder", "zurück", "voran", "vorbei", "heraus", "herein", "hinaus", "hinein", "herab",
                  "herauf", "zusammen", "dar", "empor", "voraus", "umher", "weiter", "heim", "dabei", "dafür",
                  "dagegen", "dazu", "davon", "daran", "darauf", "darin", "darum", "dadurch", "damit", "danach",
                  "zuvor", "zurecht", "wieder", "teil", "statt", "fest", "frei", "voll", "um", "gegen"}


_SEP_PARTICIPLE = ("zusammen", "zurück", "heraus", "herein", "hinaus", "hinein", "voran", "vorbei", "wieder", "durch",
                   "nieder", "empor", "hoch", "fort", "weg", "los", "auf", "aus", "bei", "ein", "mit", "nach", "vor",
                   "her", "hin", "an", "ab", "zu", "um")


@lru_cache(maxsize=100_000)
def _decompound(w: str) -> tuple[str, ...] | None:
    """Zerlegt ``w`` in Kompositumglieder (Fugenelemente bleiben am vorderen Glied) oder gibt ``None`` zurück."""
    v = _vocab()
    n = len(w)
    if n < 6 or not v:
        return None
    if n == 6 and not w.startswith(_SEP_PREFIXES):
        return None
    if _NO_SPLIT_RE.search(w):
        return None
    maxc = _max_count()
    fw = _function_words()
    best: list[tuple[float, int, int] | None] = [None] * (n + 1)  # (Kosten, Vorgänger, Anzahl Teile)
    best[0] = (0.0, -1, 0)
    for pre in _SHORT_PREFIXES:  # zweibuchstabige Präfixe (unmöglich, anwalt, abfall)
        if w.startswith(pre) and n - 2 >= 4 and w[2:] not in fw and v.get(w[2:], 0) >= (8 if n - 2 >= 5 else 25):
            best[2] = (1.6, 0, 1)
            break
    for i in range(n):
        if best[i] is None:
            continue
        base_cost, _, cnt = best[i]  # type: ignore[misc]
        for j in range(i + 3, n + 1):
            if i == 0 and j == n:
                continue  # das ganze Wort ist kein Kompositum-Glied
            core_full = w[i:j]
            last = j == n
            # Glied = Wort + optionales Fugenelement
            for link in _LINKS:
                if link and (last or not core_full.endswith(link)):
                    continue
                core = core_full[:len(core_full) - len(link)] if link else core_full
                if len(core) < 3:
                    continue
                c = v.get(core, 0)
                short_ok = False
                if i == 0 and core in _SEP_PREFIXES and not link:
                    short_ok = True
                suffix_ok = last and not link and core in _SUFFIX_PARTS and c >= 1
                if (core in _NO_PART or core in fw) and not suffix_ok and not (
                        core in _SEP_STRESS_OK and (i == 0 or (last and w[:i] in _SEP_PREFIXES))):
                    continue
                # Dehnungs-h vor Vokal gehört zum Verbstamm (steh|enden), keine Kompositumsgrenze
                if i >= 2 and w[i - 1] == "h" and w[i - 2] in "aeiouäöü" and w[i] in "aeiouäöü":
                    continue
                if c < 4 and not short_ok and not suffix_ok:
                    continue
                if len(core) < 4 and c < 40 and not short_ok and not suffix_ok:
                    continue
                if core[-1] not in _PART_END:
                    continue
                cost = base_cost + 1.0 + 0.2 * math.log10(maxc / max(c, 1))
                if best[j] is None or cost < best[j][0]:  # type: ignore[index]
                    best[j] = (cost, i, cnt + 1)
    if best[n] is None or best[n][2] < 2:  # type: ignore[index]
        return None
    parts: list[str] = []
    j = n
    while j > 0:
        _, i, _ = best[j]  # type: ignore[misc]
        parts.append(w[i:j])
        j = i
    parts.reverse()
    return tuple(parts)


# ---- Zahlwörter -------------------------------------------------------------------------------------
_NUMW = {"null": "nʊl", "eins": "aɪns", "ein": "aɪn", "eine": "aɪnə", "zwei": "tsvaɪ", "drei": "dʁaɪ", "vier": "fiːɐ",
         "fünf": "fʏnf", "sechs": "zɛks", "sieben": "ziːbən", "acht": "axt", "neun": "nɔʏn", "zehn": "tseːn",
         "elf": "ɛlf", "zwölf": "tsvœlf", "zwanzig": "tsvantsɪç", "dreißig": "dʁaɪsɪç", "vierzig": "fiːɐtsɪç",
         "fünfzig": "fʏnftsɪç", "sechzig": "zɛçtsɪç", "siebzig": "ziːptsɪç", "achtzig": "axtsɪç",
         "neunzig": "nɔʏntsɪç", "hundert": "hʊndɐt", "tausend": "taʊzənt", "und": "ʊnt", "sechzehn": "zɛçtseːn",
         "siebzehn": "ziːptseːn", "vierzehn": "fɪʁtseːn", "minus": "miːnʊs", "komma": "kɔma", "million": "mɪˈljoːn",
         "millionen": "mɪˈljoːnən", "milliarde": "mɪˈljaʁdə", "milliarden": "mɪˈljaʁdən", "billion": "bɪˈljoːn",
         "billionen": "bɪˈljoːnən", "halb": "halp", "viertel": "fɪʁtəl", "drittel": "dʁɪtəl",
         "erst": "eːɐst", "zweit": "tsvaɪt", "dritt": "dʁɪt", "viert": "fiːɐt", "fünft": "fʏnft", "sechst": "zɛkst",
         "siebt": "ziːpt", "neunt": "nɔʏnt", "zehnt": "tseːnt", "elft": "ɛlft", "zwölft": "tsvœlft"}
_NUM_ENDINGS = {"": (), "e": ("ə",), "en": ("ə", "n"), "er": ("ɐ",), "es": ("ə", "s"), "em": ("ə", "m"),
                "st": ("s", "t"), "ste": ("s", "t", "ə"), "sten": ("s", "t", "ə", "n"), "ster": ("s", "t", "ɐ"),
                "stes": ("s", "t", "ə", "s"), "stem": ("s", "t", "ə", "m")}
_NUMW_PARSED = {k: list(_fix_r(tuple(P.parse_ipa(v)))) for k, v in _NUMW.items()}
_NUMW_SORTED = sorted(_NUMW, key=len, reverse=True)
_NUM_START = re.compile(r"^(?:null|ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|zwan|dreiß|hundert|tausend|"
                        r"million|milliard|billion|minus|komma|halb|viert|dritt|erst|zweit|fünft|sechst|siebt|neunt|zehnt|elft|zwölft)")


def _number_word(w: str) -> list[str] | None:
    """Zerlegt zusammengesetzte Zahlwörter (dreiundzwanzig, zweihunderttausend ...) in Zahlmorpheme."""
    if not _NUM_START.match(w):
        return None
    pos = 0
    pieces: list[str] = []
    ending: tuple[str, ...] = ()
    while pos < len(w):
        for k in _NUMW_SORTED:
            if w.startswith(k, pos):
                if k == "eins" and pos + 4 != len(w):
                    continue
                pieces.append(k)
                pos += len(k)
                break
        else:
            tail = w[pos:]
            if pieces and tail in _NUM_ENDINGS:  # Ordnungs-/Beugungsendung (dritten, zwanzigste)
                ending = _NUM_ENDINGS[tail]
                break
            return None
    out: list[str] = []
    first = True
    for k in pieces:
        ph = [p_ for p_ in _NUMW_PARSED[k] if p_ != "ˈ"]
        if ph and ph[0] in P.VOWELS:
            ph.insert(0, "ʔ")
        if k == "und":
            out.extend(ph)
            continue
        out.append("ˈ" if first else "ˌ")
        out.extend(ph)
        first = False
    out.extend(ending)
    return out


def _simple(w: str) -> list[str]:
    """Aussprache eines Gliedes: Lexikon (auch flektiert), unbetontes Präfix, Regeln."""
    lex = _lexicon()
    if w in lex:
        return list(lex[w])
    for suf, ph in _INFL:
        stem = w[:-len(suf)]
        if w.endswith(suf) and len(stem) >= 4 and stem in lex and stem not in _function_words():
            base = list(lex[stem])
            add = list(ph)
            if base and base[-1] == "ə" and add and add[0] == "ə":
                add = add[1:]
            elif base and base[-1] == "ɐ" and add and add[0] == "ə":
                base[-1] = "ʁ"
            return base + add
    pre = _unstressed_prefix(w)
    if pre is not None:
        return list(_PREFIX_PH[pre]) + _with_stress(_simple(w[len(pre):]))
    return _rules_word(w)


def _with_stress(ph: list[str], mark: str = "ˈ") -> list[str]:
    """Setzt eine Betonungsmarke vor die erste Silbe, falls das Lexikon keine enthält (z. B. Präfixe)."""
    if "ˈ" in ph or "ˌ" in ph:
        return ph
    for i, p_ in enumerate(ph):
        if p_ in P.VOWELS:
            j = i
            while j > 0 and ph[j - 1] in P.CONSONANTS:
                j -= 1
            return ph[:j] + [mark] + ph[j:]
    return ph


def _secondary(ph: list[str]) -> list[str]:
    return [("ˌ" if p_ == "ˈ" else p_) for p_ in ph]


def _word_rules(w: str) -> list[str]:
    lex = _lexicon()
    if w in lex:
        return list(lex[w])
    nw = _number_word(w)
    if nw is not None:
        return nw
    pre = _unstressed_prefix(w)
    if pre is not None and _strong_known(w[len(pre):]):
        return list(_PREFIX_PH[pre]) + _with_stress(_word_rules(w[len(pre):]))
    for sp_ in _SEP_PARTICIPLE:
        if w.startswith(sp_ + "ge") and len(w) >= len(sp_) + 6:
            rest = w[len(sp_):]
            if _unstressed_prefix(rest) == "ge":
                return _with_stress(_simple(sp_)) + _secondary(_word_rules(rest))
    parts = _decompound(w)
    if parts is None:
        if pre is not None:
            return list(_PREFIX_PH[pre]) + _with_stress(_word_rules(w[len(pre):]))
        m_suf = _SUFFIX_SPLIT_RE.match(w)
        if m_suf and len(m_suf.group(1)) >= 3:
            stem, suf, end = m_suf.group(1), m_suf.group(2), m_suf.group(3)
            return _word_rules(stem) + _secondary(_with_stress(_simple(suf + (end or ""))))
        return _simple(w)
    out: list[str] = []
    for i, part in enumerate(parts):
        ph = _with_stress(_word_rules(part) if len(part) >= 6 else _simple(part))
        if i > 0:
            if part in ("und",):
                ph = [p_ for p_ in ph if p_ not in ("ˈ", "ˌ")]
            else:
                ph = _secondary(ph)
        out.extend(ph)
    return out


# ====================================================================================================
# Text-Ebene
# ====================================================================================================
_TOKEN_RE = re.compile(r"[^\W\d_]+(?:['’\-][^\W\d_]+)*|[,.;:!?]|-+|\d+")
_HAS_DIGIT = re.compile(r"\d")
_PUNCT = {",": ",", ".": ".", ";": ";", ":": ":", "!": "!", "?": "?", "-": "-"}


def _is_acronym(tok: str) -> bool:
    if len(tok) == 1:
        return tok.isupper()
    letters = [c for c in tok if c.isalpha()]
    if len(letters) < 2 or not tok.isupper() or "-" in tok or "'" in tok:
        return False
    low = tok.lower()
    if low in _lexicon():
        return False
    if _vocab().get(low, 0) >= 5 and len(low) > 2:
        return False
    return len(letters) <= 6


def to_phonemes(normalized_text: str) -> list[str]:
    """Normalisierter Text → Liste von Phonemsymbolen (siehe Modul-Docstring für das Format)."""
    text = normalized_text
    if _HAS_DIGIT.search(text):
        from stimme.text.normalize import normalize

        text = normalize(text)
    out: list[str] = []
    for m in _TOKEN_RE.finditer(text):
        tok = m.group()
        if tok[0] in _PUNCT and (len(tok) == 1 or tok[0] == "-"):
            if out and out[-1] != P.SP_TOKEN and out[-1] not in P.PUNCT:  # kein Anfangs-/Doppel-Satzzeichen
                out.append(_PUNCT[tok[0]])
            continue
        if _is_acronym(tok):
            ph = spell_letters(tok)
        else:
            ph = list(word_to_phonemes(tok))
        if not ph:
            continue
        if out and out[-1] not in P.PUNCT and out[-1] != P.SP_TOKEN:
            out.append(P.SP_TOKEN)
        out.extend(ph)
    return out


def text_to_ids(text: str) -> list[int]:
    """Rohtext → Phonem-IDs: ``ids(to_phonemes(normalize(text)))``."""
    from stimme.text.normalize import normalize

    return P.encode(to_phonemes(normalize(text)))
