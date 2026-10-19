"""Zahlen → deutsche Wörter (Kardinal, Ordinal, Jahr, Dezimal, Bruch, Ziffernfolgen, römische Zahlen).

Reine Funktionen ohne Kontextwissen; die kontextabhängige Wahl (Ordinalendung, ``ein``/``eins``, Jahr oder Menge)
liegt in ``normalize.py``.
"""
from __future__ import annotations

import re

_ONES = ["null", "eins", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf",
         "dreizehn", "vierzehn", "fünfzehn", "sechzehn", "siebzehn", "achtzehn", "neunzehn"]
_TENS = {2: "zwanzig", 3: "dreißig", 4: "vierzig", 5: "fünfzig", 6: "sechzig", 7: "siebzig", 8: "achtzig", 9: "neunzig"}

# Ordinalstämme (ohne Endung)
_ORD_STEM = {1: "erst", 2: "zweit", 3: "dritt", 4: "viert", 5: "fünft", 6: "sechst", 7: "siebt", 8: "acht", 9: "neunt",
             10: "zehnt", 11: "elft", 12: "zwölft", 13: "dreizehnt", 14: "vierzehnt", 15: "fünfzehnt",
             16: "sechzehnt", 17: "siebzehnt", 18: "achtzehnt", 19: "neunzehnt"}

# Potenzen von 1000: Index 2 = Million, 3 = Milliarde, ...
_BIG = {2: ("Million", "Millionen"), 3: ("Milliarde", "Milliarden"), 4: ("Billion", "Billionen"),
        5: ("Billiarde", "Billiarden"), 6: ("Trillion", "Trillionen"), 7: ("Trilliarde", "Trilliarden")}
MAX_CARDINAL = 10 ** 24 - 1

# Formen von „eins“ je nach Verwendung
ONE_FORMS = ("eins", "ein", "eine", "einen", "einem", "einer", "eines")

ORDINAL_ENDINGS = ("e", "en", "er", "es", "em")


def _below_100(n: int, one: str) -> str:
    if n < 20:
        return one if n == 1 else _ONES[n]
    t, r = divmod(n, 10)
    if r == 0:
        return _TENS[t]
    return ("ein" if r == 1 else _ONES[r]) + "und" + _TENS[t]


def _below_1000(n: int, one: str) -> str:
    h, r = divmod(n, 100)
    out = ""
    if h:
        out = ("ein" if h == 1 else _ONES[h]) + "hundert"
    if r:
        out += _below_100(r, one)
    return out


def _below_million(n: int, one: str) -> str:
    th, r = divmod(n, 1000)
    out = ""
    if th:
        out = _below_1000(th, "ein") + "tausend"
    if r:
        out += _below_1000(r, one)
    return out


def _strip_leading_ein(s: str) -> str:
    # „einhundert“ → „hundert“, „eintausend“ → „tausend“ (gesprochen üblich); „einundzwanzig“ bleibt.
    if s.startswith("einhundert") or s.startswith("eintausend"):
        return s[3:]
    return s


def cardinal(n: int, one: str = "eins") -> str:
    """Grundzahl als Wort. ``one`` ersetzt die letzte „eins“ (z. B. ``ein`` für „ein Euro“, ``eine``).

    >>> cardinal(1989)
    'tausendneunhundertneunundachtzig'
    >>> cardinal(21)
    'einundzwanzig'
    """
    n = int(n)
    if n < 0:
        return "minus " + cardinal(-n, one)
    if n > MAX_CARDINAL:
        return digits(str(n))
    if n == 0:
        return "null"
    if n < 1_000_000:
        return _strip_leading_ein(_below_million(n, one))
    # Gruppen zu je 1000
    groups: list[int] = []
    m = n
    while m:
        m, g = divmod(m, 1000)
        groups.append(g)
    parts: list[str] = []
    for i in range(len(groups) - 1, 1, -1):
        g = groups[i]
        if not g:
            continue
        sing, plur = _BIG[i]
        if g == 1:
            parts.append("eine " + sing)
        else:
            parts.append(_below_1000(g, "eine") + " " + plur)
    low = groups[1] * 1000 + groups[0]
    if low:
        parts.append(_below_million(low, one))
    return " ".join(parts)


def ordinal(n: int, ending: str = "e") -> str:
    """Ordnungszahl mit Endung (``e, en, er, es, em``; leer = nur Stamm).

    >>> ordinal(3, "en")
    'dritten'
    >>> ordinal(21)
    'einundzwanzigste'
    """
    n = int(n)
    if n < 0:
        return "minus " + ordinal(-n, ending)
    if n == 0:
        return "nullte" if ending == "e" else "null" + "t" + ending
    if n < 20:
        return _ORD_STEM[n] + ending
    if n > MAX_CARDINAL:
        return digits(str(n)) + ending
    if n >= 1_000_000:
        r = n % 1_000_000
        head = n - r
        if r:
            return cardinal(head) + " " + ordinal(r, ending)
        millions = head // 1_000_000
        return (cardinal(millions, "ein").replace(" ", "") if millions != 1 else "") + "millionst" + ending
    # < 1 000 000
    r = n % 100
    if 1 <= r < 20:
        head = n - r
        return _strip_leading_ein((_below_million(head, "ein") if head else "") + _ORD_STEM[r]) + ending
    word = _strip_leading_ein(_below_million(n, "ein"))
    return word + "st" + ending


def digits(s: str, sep: str = " ") -> str:
    """Ziffernfolge einzeln gesprochen (Telefonnummern, Kennungen): ``'030'`` → ``'null drei null'``."""
    return sep.join(_ONES[int(c)] for c in s if c.isdigit())


def decimal(int_part: str, frac_part: str) -> str:
    """Dezimalzahl mit Komma: ``('3', '14')`` → ``'drei Komma eins vier'``."""
    ip = int(int_part or "0")
    head = cardinal(ip, "eins")
    return head + " Komma " + digits(frac_part)


def year(n: int) -> str:
    """Jahreszahl: 1100–1999 als „neunzehnhundert…“, sonst gewöhnliche Grundzahl (2021 → zweitausendeinundzwanzig)."""
    if 1100 <= n <= 1999:
        h, r = divmod(n, 100)
        return _below_100(h, "eins") + "hundert" + (_below_100(r, "eins") if r else "")
    return cardinal(n)


_FRACTION_NOUN = {3: "Drittel", 4: "Viertel", 5: "Fünftel", 6: "Sechstel", 7: "Siebtel", 8: "Achtel", 9: "Neuntel",
                  10: "Zehntel", 100: "Hundertstel", 1000: "Tausendstel"}


def fraction(num: int, den: int) -> str:
    """Bruch: (1, 2) → „ein halb“, (3, 4) → „drei Viertel“."""
    if den == 2:
        return "ein halb" if num == 1 else cardinal(num, "ein") + " halbe"
    noun = _FRACTION_NOUN.get(den)
    if noun is None:
        noun = ordinal(den, "")
        noun = noun[0].upper() + noun[1:] + "el"
    return cardinal(num, "ein") + " " + noun


_UNICODE_FRACTIONS = {"½": (1, 2), "⅓": (1, 3), "⅔": (2, 3), "¼": (1, 4), "¾": (3, 4), "⅕": (1, 5), "⅖": (2, 5),
                      "⅗": (3, 5), "⅘": (4, 5), "⅙": (1, 6), "⅚": (5, 6), "⅛": (1, 8), "⅜": (3, 8), "⅝": (5, 8),
                      "⅞": (7, 8)}
UNICODE_FRACTIONS = _UNICODE_FRACTIONS

# --- römische Zahlen ---------------------------------------------------------------------------------------------
_ROMAN_RE = re.compile(r"^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$")
_ROMAN_VAL = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100, "D": 500, "M": 1000}


def roman_to_int(s: str) -> int | None:
    """Kanonische römische Zahl → int (sonst ``None``)."""
    if not s or not _ROMAN_RE.match(s):
        return None
    total = 0
    prev = 0
    for ch in reversed(s):
        v = _ROMAN_VAL[ch]
        total += -v if v < prev else v
        prev = max(prev, v)
    return total or None


# --- Mengenangaben für Zahl + Einheit (Singular/Plural) ---------------------------------------------------------------

def cardinal_for_noun(n: int, feminine: bool = False) -> str:
    """Grundzahl vor einem Nomen: ``ein``/``eine`` statt ``eins``."""
    return cardinal(n, "eine" if feminine else "ein")


def capitalize_first(s: str) -> str:
    return s[:1].upper() + s[1:] if s else s
