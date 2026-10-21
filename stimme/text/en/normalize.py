"""Englische Text-Normalisierung (von Grund auf, regelbasiert, ohne Wörterbuch/Modell).

``normalize(text)`` macht aus beliebigem englischem Text lesbaren Text aus Wörtern und der Interpunktion ``, . ? ! ; :``:
Zahlen, Ordinale, Jahre, Daten, Uhrzeiten, Währungen, Prozent, Brüche, Einheiten, Abkürzungen (Mr., Dr., St. ...), Symbole,
URLs/E-Mails und Akronyme/Initialen (als Buchstabennamen) werden ausgeschrieben. Die Groß-/Kleinschreibung bleibt erhalten
(``textsplit`` braucht Großbuchstaben als Satzanfang; das Kleinschreiben passiert erst beim Kodieren in IDs).

Die Heuristiken (Jahr oder Menge, St. = Saint/Street, Akronym buchstabieren oder sprechen) sind in ``docs/TTS_ENGLISH.md``
mit ihren Grenzen beschrieben. Es gibt keine Aussprache-Information: Buchstabennamen sind nur *Schreibweisen* (``bee``, ``see``).
"""
from __future__ import annotations

import re
import unicodedata

# --------------------------------------------------------------------------------------------------
# Zahlwörter
# --------------------------------------------------------------------------------------------------
_ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
         "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"]
_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]
_SCALES = ["", "thousand", "million", "billion", "trillion", "quadrillion"]
_ORD_IRREG = {"one": "first", "two": "second", "three": "third", "five": "fifth", "eight": "eighth", "nine": "ninth",
              "twelve": "twelfth"}


def _under_1000(n: int) -> list[str]:
    out: list[str] = []
    if n >= 100:
        out += [_ONES[n // 100], "hundred"]
        n %= 100
    if n >= 20:
        out.append(_TENS[n // 10] + ("-" + _ONES[n % 10] if n % 10 else ""))
    elif n > 0 or not out:
        if n > 0:
            out.append(_ONES[n])
    return out


def cardinal(n: int) -> str:
    """Ganze Zahl -> Wörter (``-`` zwischen Zehner und Einer wird später zu Leerzeichen)."""
    if n < 0:
        return "minus " + cardinal(-n)
    if n < 20:
        return _ONES[n]
    if n >= 10 ** (3 * len(_SCALES)):
        return " ".join(_ONES[int(d)] for d in str(n))
    parts: list[str] = []
    groups: list[int] = []
    while n:
        groups.append(n % 1000)
        n //= 1000
    for i in range(len(groups) - 1, -1, -1):
        g = groups[i]
        if g:
            parts += _under_1000(g)
            if _SCALES[i]:
                parts.append(_SCALES[i])
    return " ".join(parts)


def ordinal_word(words: str) -> str:
    """Letztes Wort eines Zahlworts in die Ordnungszahl verwandeln (``twenty-one`` -> ``twenty-first``)."""
    head, sep, last = words.rpartition(" ")
    h2, sep2, l2 = last.rpartition("-")
    base = l2
    if base in _ORD_IRREG:
        o = _ORD_IRREG[base]
    elif base.endswith("y"):
        o = base[:-1] + "ieth"
    else:
        o = base + "th"
    return head + sep + h2 + sep2 + o


def ordinal(n: int) -> str:
    return ordinal_word(cardinal(n))


def digits_spoken(s: str) -> str:
    return " ".join("oh" if d == "0" else _ONES[int(d)] for d in s if d.isdigit())


def decimal_words(int_part: str, frac: str) -> str:
    return cardinal(int(int_part or "0")) + " point " + " ".join(_ONES[int(d)] for d in frac)


def year_words(y: int) -> str:
    if y % 1000 == 0:
        return cardinal(y)
    if 2000 < y < 2010:
        return "two thousand " + _ONES[y - 2000]
    hi, lo = divmod(y, 100)
    if lo == 0:
        return cardinal(hi) + " hundred"
    if lo < 10:
        return cardinal(hi) + " oh " + _ONES[lo]
    return cardinal(hi) + " " + cardinal(lo)


# --------------------------------------------------------------------------------------------------
# Tabellen
# --------------------------------------------------------------------------------------------------
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November",
          "December"]
_MONTH_ABBR = {"jan": 0, "feb": 1, "mar": 2, "apr": 3, "jun": 5, "jul": 6, "aug": 7, "sep": 8, "sept": 8, "oct": 9,
               "nov": 10, "dec": 11}
_MONTH_FULL = {m.lower(): i for i, m in enumerate(MONTHS)}
_MONTH_RE = "(?:" + "|".join(MONTHS) + "|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)"

# Buchstabennamen (nur Schreibweisen, damit Akronyme/Initialen vom Zeichenmodell gelesen werden können)
LETTER_NAMES = {"a": "ay", "b": "bee", "c": "see", "d": "dee", "e": "ee", "f": "eff", "g": "gee", "h": "aitch", "i": "eye",
                "j": "jay", "k": "kay", "l": "ell", "m": "em", "n": "en", "o": "oh", "p": "pee", "q": "cue", "r": "are",
                "s": "ess", "t": "tee", "u": "you", "v": "vee", "w": "double you", "x": "ex", "y": "why", "z": "zee"}

# Abkürzungen mit Punkt (Schlüssel klein, ohne Punkt) -> Ausschreibung
_ABBR = {
    "mr": "Mister", "mrs": "Missus", "ms": "Miss", "dr": "Doctor", "prof": "Professor", "jr": "Junior", "sr": "Senior",
    "mt": "Mount", "ft": "Fort", "gen": "General", "col": "Colonel", "capt": "Captain", "lt": "Lieutenant",
    "sgt": "Sergeant", "cmdr": "Commander", "adm": "Admiral", "maj": "Major", "rev": "Reverend", "hon": "Honorable",
    "sen": "Senator", "rep": "Representative", "gov": "Governor", "pres": "President", "supt": "Superintendent",
    "vs": "versus", "etc": "et cetera", "inc": "Incorporated", "corp": "Corporation", "ltd": "Limited", "co": "Company",
    "dept": "Department", "univ": "University", "ave": "Avenue", "blvd": "Boulevard", "rd": "Road", "approx": "approximately",
    "est": "established", "vol": "volume", "vols": "volumes", "fig": "figure", "ed": "edition", "eds": "editors",
    "ch": "chapter", "pp": "pages", "p": "page", "ca": "circa", "cf": "compare", "viz": "namely", "misc": "miscellaneous",
    "assn": "Association", "bros": "Brothers", "esq": "Esquire", "messrs": "Messieurs", "mme": "Madame",
}
# Titel: nur großgeschrieben und vor einem Großbuchstaben (Mr. Smith, Gen. Grant); Punkt optional
_TITLES = {"mr", "mrs", "ms", "dr", "prof", "gen", "col", "capt", "lt", "sgt", "rev", "hon", "sen", "rep", "gov", "pres",
           "mt", "ft", "cmdr", "adm", "maj", "supt", "mme", "messrs"}
# sonstige Abkürzungen: immer mit Punkt (vor Leerzeichen/Satzzeichen/Ende)
_ABBR_ANY = {"jr", "sr", "vs", "inc", "corp", "ltd", "co", "dept", "univ", "ave", "blvd", "rd", "approx", "vol", "vols",
             "fig", "viz", "misc", "assn", "bros", "esq"} | _TITLES
_ROMAN_CARDINAL_CTX = {"war", "chapter", "part", "act", "section", "volume", "book", "phase", "type", "level", "class",
                       "grade", "episode", "number", "no", "article", "title", "appendix", "table", "figure"}

# Einheiten (nach Zahl): Schlüssel -> (Singular, Plural)
_UNITS = {
    "km": ("kilometer", "kilometers"), "m": ("meter", "meters"), "cm": ("centimeter", "centimeters"),
    "mm": ("millimeter", "millimeters"), "kg": ("kilogram", "kilograms"), "g": ("gram", "grams"), "mg": ("milligram", "milligrams"),
    "lb": ("pound", "pounds"), "lbs": ("pound", "pounds"), "oz": ("ounce", "ounces"), "ft": ("foot", "feet"),
    "mi": ("mile", "miles"), "yd": ("yard", "yards"), "l": ("liter", "liters"), "ml": ("milliliter", "milliliters"),
    "mph": ("mile per hour", "miles per hour"), "kph": ("kilometer per hour", "kilometers per hour"),
    "km/h": ("kilometer per hour", "kilometers per hour"), "hz": ("hertz", "hertz"), "khz": ("kilohertz", "kilohertz"),
    "mhz": ("megahertz", "megahertz"), "ghz": ("gigahertz", "gigahertz"), "kb": ("kilobyte", "kilobytes"),
    "mb": ("megabyte", "megabytes"), "gb": ("gigabyte", "gigabytes"), "tb": ("terabyte", "terabytes"),
    "kw": ("kilowatt", "kilowatts"), "w": ("watt", "watts"), "v": ("volt", "volts"),
    "hr": ("hour", "hours"), "hrs": ("hours", "hours"), "min": ("minute", "minutes"), "mins": ("minutes", "minutes"),
    "sec": ("second", "seconds"), "secs": ("seconds", "seconds"), "ms": ("millisecond", "milliseconds"),
    "s": ("second", "seconds"), "h": ("hour", "hours"),
}
_UNITS_ATTACHED_ONLY = {"l", "m", "g", "s", "h", "v", "w"}  # Einbuchstaben-Einheiten nur ohne Leerzeichen ("5kg" ok, "5 a" nie)
_UNIT_RE = "|".join(sorted((re.escape(k) for k in _UNITS), key=len, reverse=True))

_CURRENCY = {"$": ("dollar", "dollars", "cent", "cents"), "£": ("pound", "pounds", "penny", "pence"),
             "€": ("euro", "euros", "cent", "cents"), "¥": ("yen", "yen", "sen", "sen")}
_BIG = r"(?:thousand|million|billion|trillion|[kKmMbB])\b"
_BIG_WORD = {"k": "thousand", "m": "million", "b": "billion"}

# Aussprechbare Akronyme (werden als Wort gesprochen, nicht buchstabiert) – Regeln, keine Aussprache
_WORD_ACRONYMS = {"NASA", "NATO", "UNESCO", "UNICEF", "OPEC", "FIFA", "LASER", "RADAR", "SCUBA", "AIDS", "ASAP", "NAFTA",
                  "OSHA", "HIPAA", "COVID", "SARS", "SIM", "PIN", "RAM", "ROM", "JPEG", "GIF", "NASCAR", "WASP", "AWOL",
                  "YOLO", "LEGO", "IKEA", "ASCII", "BASIC", "FORTRAN", "COBOL", "MATLAB", "PDF", "PERL", "SQL", "UFO"}
_SPELLED_EXTRA = {"PDF", "SQL", "UFO"}  # werden trotzdem buchstabiert (Gegenmenge zur Wortliste)
_WORD_ACRONYMS -= _SPELLED_EXTRA
_ROMAN = re.compile(r"^(?=[IVXLCDM])M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$")
_ROMAN_VAL = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100, "D": 500, "M": 1000}

_YEAR_PREV = {"in", "since", "by", "during", "until", "till", "from", "of", "year", "circa", "before", "after", "around",
              "early", "late", "mid", "to", "and", "between", "the", "through", "than", "summer", "winter", "spring", "autumn", "fall"}

_SYMBOLS = {"&": " and ", "@": " at ", "+": " plus ", "=": " equals ", "~": " about ", "*": " ", "^": " ", "|": " ", "\\": " ",
            "_": " ", "<": " less than ", ">": " greater than ", "§": " section ", "©": " copyright ", "®": " ", "™": " ",
            "•": ", ", "·": " ", "°": " degrees ", "×": " times ", "÷": " divided by ", "±": " plus or minus ", "½": " one half ",
            "¼": " one quarter ", "¾": " three quarters "}

_FRACTION_NAMES = {2: ("half", "halves"), 4: ("quarter", "quarters")}


def roman_to_int(s: str) -> int:
    total = 0
    for i, ch in enumerate(s):
        v = _ROMAN_VAL[ch]
        total += -v if i + 1 < len(s) and _ROMAN_VAL[s[i + 1]] > v else v
    return total


# --------------------------------------------------------------------------------------------------
# Hilfsfunktionen
# --------------------------------------------------------------------------------------------------
def _num(s: str) -> int:
    return int(s.replace(",", ""))


def _plural(n_text: str, sing: str, plur: str) -> str:
    return sing if n_text in ("1", "1.0") else plur


def _money(m: re.Match) -> str:
    sym, amount, big = m.group("sym"), m.group("amt"), m.group("big")
    sing, plur, csing, cplur = _CURRENCY[sym]
    amount = amount.replace(",", "")
    if big:
        b = _BIG_WORD.get(big.lower(), big.lower())
        if "." in amount:
            w = decimal_words(*amount.split("."))
        else:
            w = cardinal(int(amount))
        return f" {w} {b} {plur} "
    if "." in amount:
        whole, frac = amount.split(".")
        frac = (frac + "0")[:2] if len(frac) <= 2 else frac
        if len(frac) > 2:
            return f" {decimal_words(whole, frac)} {plur} "
        w, c = int(whole or "0"), int(frac)
        cents = f"{cardinal(c)} {csing if c == 1 else cplur}"
        if w == 0 and c:
            return f" {cents} "
        out = f"{cardinal(w)} {sing if w == 1 else plur}"
        return f" {out} and {cents} " if c else f" {out} "
    n = int(amount)
    return f" {cardinal(n)} {sing if n == 1 else plur} "


def _spell_letters(s: str) -> str:
    return " ".join(LETTER_NAMES[c] for c in s.lower() if c in LETTER_NAMES)


def _time_words(h: int, mnt: int, ampm: str | None) -> str:
    if ampm:
        hw = cardinal(12 if h == 0 else h - 12 if h > 12 else h)
    else:
        hw = cardinal(h)
    if mnt == 0:
        if ampm:
            out = hw
        elif 1 <= h <= 12:
            out = hw + " o'clock"
        else:
            out = (hw + " hundred") if h else "zero hundred"
    elif mnt < 10:
        out = f"{hw} oh {_ONES[mnt]}"
    else:
        out = f"{hw} {cardinal(mnt)}"
    if ampm:
        out += " " + _spell_letters(re.sub(r"[^a-z]", "", ampm.lower()))
    return out


# --------------------------------------------------------------------------------------------------
# Hauptpipeline
# --------------------------------------------------------------------------------------------------
_QUOTES = {"“": '"', "”": '"', "„": '"', "«": '"', "»": '"', "‘": "'", "’": "'", "‚": "'", "`": "'", "´": "'", "′": "'"}
_DASHES = {"–": " - ", "—": " - ", "―": " - ", "‒": " - ", "−": "-", "‐": "-", "‑": "-"}

_URL = re.compile(r"\b(?:https?://|www\.)[^\s,;]+|\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b|\b[\w-]+(?:\.[\w-]+)*\.(?:com|org|net|edu|gov|io|co\.uk|info)\b(?:/[^\s,;]*)?", re.I)


def _speak_url(m: re.Match) -> str:
    u = m.group(0)
    u = re.sub(r"^https?://", "", u)
    u = u.rstrip(".")
    u = u.replace("@", " at ").replace(".", " dot ").replace("/", " slash ").replace("-", " dash ").replace("_", " underscore ")
    u = re.sub(r"\d+", lambda d: " " + digits_spoken(d.group(0)) + " ", u)
    return " " + u + " "


def _prep_chars(text: str) -> str:
    text = unicodedata.normalize("NFKC", text)
    for k, v in {**_QUOTES, **_DASHES}.items():
        text = text.replace(k, v)
    text = text.replace("…", "...")
    text = "".join(" " if (ord(c) < 32 or unicodedata.category(c) in ("Cf", "Zs")) else c for c in text)
    return text


_KEEP_NONASCII = set("°£€¥½¼¾×÷±§©®™•·")


def _fold_ascii(text: str) -> str:
    """Akzente entfernen (café -> cafe); Unbekanntes (Emoji, andere Schriften) wird zu Leerzeichen."""
    out = []
    for ch in text:
        if ord(ch) < 128 or ch in _KEEP_NONASCII:
            out.append(ch)
            continue
        d = unicodedata.normalize("NFKD", ch)
        base = "".join(c for c in d if ord(c) < 128 and not unicodedata.combining(c))
        out.append(base if base else (" " if not ch.isalpha() else " "))
    return "".join(out)


def _prev_word(m: re.Match) -> str:
    before = m.string[:m.start()].split()
    return re.sub(r"[^a-z]", "", before[-1].lower()) if before else ""


def _plain_number(m: re.Match) -> str:
    neg, s = m["neg"], m["num"]
    out = ""
    if re.fullmatch(r"\d{4}", s) and 1100 <= int(s) <= 2099 and not neg:
        nxt = m.string[m.end():].split(" ", 2)
        nxt_w = re.sub(r"[^A-Za-z]", "", next((w for w in nxt if w), ""))
        plural_noun = len(nxt_w) > 3 and nxt_w.endswith("s") and nxt_w.lower() not in _MONTH_FULL
        pre = _prev_word(m)
        if pre in _YEAR_PREV or pre in _MONTH_FULL or not plural_noun:
            return " " + year_words(int(s)) + " "
    if "." not in s and "," not in s and len(s) > 1 and s[0] == "0":
        out = digits_spoken(s)
    elif "." in s:
        a, b = s.split(".")
        out = decimal_words(a.replace(",", ""), b)
    else:
        s2 = s.replace(",", "")
        out = digits_spoken(s2) if (len(s2) > 15 or (len(s2) >= 7 and "," not in s)) else cardinal(int(s2))
    return " " + ("minus " if neg else "") + out + " "


def _fraction(m: re.Match) -> str:
    a, b = int(m[1]), int(m[2])
    if not (a < b <= 100) or b < 2:
        return f" {cardinal(a)} {cardinal(b)} "  # 24/7 -> twenty four seven
    if b in _FRACTION_NAMES:
        nm = _FRACTION_NAMES[b][1 if a != 1 else 0]
    else:
        nm = ordinal(b) + ("s" if a != 1 else "")
    return f" {cardinal(a)} {nm} "


def _unit(m: re.Match) -> str:
    n, u = m["n"], m["u"]
    sing, plur = _UNITS[u.lower()]
    val = n.replace(",", "")
    words = decimal_words(*val.split(".")) if "." in val else cardinal(int(val))
    return f" {words} {sing if val == '1' else plur} "


def _expand_numbers(text: str) -> str:
    def iso(m):
        y, mo, d = int(m[1]), int(m[2]), int(m[3])
        if 1 <= mo <= 12 and 1 <= d <= 31:
            return f" {MONTHS[mo - 1]} {ordinal(d)}, {year_words(y)} "
        return m[0]
    text = re.sub(r"\b(1[0-9]{3}|20[0-9]{2})-(\d{1,2})-(\d{1,2})\b", iso, text)

    def us(m):
        mo, d, y = int(m[1]), int(m[2]), int(m[3])
        if 1 <= mo <= 12 and 1 <= d <= 31:
            if y < 100:
                y += 1900 if y >= 50 else 2000
            return f" {MONTHS[mo - 1]} {ordinal(d)}, {year_words(y)} "
        return m[0]
    text = re.sub(r"\b(\d{1,2})/(\d{1,2})/(\d{4}|\d{2})\b", us, text)

    # Telefonnummern 555-1234 -> Ziffernfolge mit Pause
    text = re.sub(r"\b(\d{3})-(\d{4})\b", lambda m: f" {digits_spoken(m[1])}, {digits_spoken(m[2])} ", text)
    # Bereiche 1990-1995, 5-10 -> "to"
    text = re.sub(r"(?<=\d)\s?[-–]\s?(?=\d)", " to ", text)

    # Währung
    text = re.sub(r"(?P<sym>[$£€¥])\s?(?P<amt>(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(?:\s?(?P<big>" + _BIG + "))?", _money, text)

    # Uhrzeit
    def tm(m):
        h, mnt = int(m["h"]), int(m["m"] or 0)
        if mnt > 59 or h > 24:
            return m[0]
        return " " + _time_words(h, mnt, m["ap"]) + " "
    text = re.sub(r"\b(?P<h>\d{1,2}):(?P<m>[0-5]\d)(?::[0-5]\d)?\s?(?P<ap>[ap]\.?m\.?|[AP]\.?M\.?)?(?![\w:])", tm, text)
    text = re.sub(r"\b(?P<h>\d{1,2})(?P<m>)\s?(?P<ap>[ap]\.m\.?|[AP]\.M\.?|am\b|pm\b|AM\b|PM\b)", tm, text)

    # Prozent, Grad
    text = re.sub(r"((?:\d{1,3}(?:,\d{3})+|\d+))\.(\d+)\s?%", lambda m: f" {decimal_words(m[1].replace(',', ''), m[2])} percent ", text)
    text = re.sub(r"((?:\d{1,3}(?:,\d{3})+|\d+))\s?%", lambda m: f" {cardinal(_num(m[1]))} percent ", text)
    text = re.sub(r"(-?\d+(?:\.\d+)?)\s?°\s?([CF])\b",
                  lambda m: f" {m[1]} degrees {'Celsius' if m[2] == 'C' else 'Fahrenheit'} ", text)

    # Ordnungszahlen
    text = re.sub(r"\b((?:\d{1,3}(?:,\d{3})+|\d+))(?:st|nd|rd|th)\b", lambda m: " " + ordinal(_num(m[1])) + " ", text, flags=re.I)

    # Monat + Tag:  "March 5" -> "March fifth"
    text = re.sub(r"\b(" + _MONTH_RE + r")\.?\s+(\d{1,2})\b(?![\d.,]\d|\s?%)",
                  lambda m: f"{m[1]} {ordinal(int(m[2]))}" if 1 <= int(m[2]) <= 31 else m[0], text)

    # Brüche
    text = re.sub(r"(?<![\d/.])(\d{1,3})/(\d{1,3})(?![\d/])", _fraction, text)

    # Einheiten direkt nach der Zahl
    units_long = "|".join(sorted((re.escape(k) for k in _UNITS if k not in _UNITS_ATTACHED_ONLY), key=len, reverse=True))
    units_short = "|".join(re.escape(k) for k in sorted(_UNITS_ATTACHED_ONLY))
    text = re.sub(r"(?<![\w.])(?P<n>(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s?(?P<u>" + units_long + r")\b(?![\w/'-])", _unit, text, flags=re.I)
    text = re.sub(r"(?<![\w.])(?P<n>(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(?P<u>" + units_short + r")\b(?![\w/'-])", _unit, text)

    # Nummernzeichen
    text = re.sub(r"#\s?(\d+)", lambda m: f" number {cardinal(int(m[1]))} ", text)
    text = re.sub(r"\bNo\.\s?(\d+)", lambda m: f" number {cardinal(int(m[1]))} ", text)

    # Jahre, Dezimalzahlen, Kardinalzahlen
    text = re.sub(r"(?<![\w.])(?P<neg>-?)(?P<num>(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(?![\w])", _plain_number, text)
    text = re.sub(r"\d+", lambda m: " " + cardinal(int(m[0])) + " ", text)  # Reste in Wörtern (b2b, 3d)
    return text


def _expand_abbreviations(text: str) -> str:
    text = re.sub(r"\bSt\.\s+(?=[A-Z])", "Saint ", text)
    text = re.sub(r"(?<=[A-Za-z0-9])\s+St\.(?=\s|$|[,;:])", " Street", text)
    text = re.sub(r"\bSt\.", "Saint", text)

    titles = "|".join(k.capitalize() for k in sorted(_TITLES, key=len, reverse=True))
    text = re.sub(r"\b(" + titles + r")\.?(?=\s+[A-Z])", lambda m: _ABBR[m[1].lower()], text)
    text = re.sub(r"\b(" + "|".join(sorted(_ABBR_ANY, key=len, reverse=True)) + r")\.(?=\s|$|[,;:)])",
                  lambda m: _ABBR[m[1].lower()], text, flags=re.I)
    text = re.sub(r"\b(p|pp|ch|ca|ed|eds|est|cf)\.\s?(?=\d)", lambda m: _ABBR[m[1].lower()] + " ", text, flags=re.I)
    text = re.sub(r"\betc\.(?=\s+[A-Z])", "et cetera.", text)
    text = re.sub(r"\betc\.?", "et cetera", text, flags=re.I)
    text = re.sub(r"\be\.g\.", "for example", text, flags=re.I)
    text = re.sub(r"\bi\.e\.", "that is", text, flags=re.I)
    text = re.sub(r"\bet al\.?", "et al", text)
    text = re.sub(r"\b[ap]\.m\.(?=\s|$|[,.;:!?])", lambda m: " " + _spell_letters(m[0]) + " ", text, flags=re.I)
    text = re.sub(r"\bU\.S\.A\.?", lambda m: " " + _spell_letters("USA") + " ", text)
    text = re.sub(r"\bU\.S\.?(?=\s|$|[,;:!?])", lambda m: " " + _spell_letters("US") + " ", text)
    text = re.sub(r"\bU\.K\.?", lambda m: " " + _spell_letters("UK") + " ", text)
    return text


def _acronym(m: re.Match) -> str:
    w = m[0]
    plural = w.endswith("s") and len(w) > 2 and w[:-1].isupper()
    core = w[:-1] if plural else w
    if core in _WORD_ACRONYMS:
        return w
    prev = m.string[:m.start()].split()[-1] if m.string[:m.start()].split() else ""
    if _ROMAN.match(core) and prev[:1].isupper() and prev != "I" and (len(core) >= 2):
        n = roman_to_int(core)
        if prev.lower() in _ROMAN_CARDINAL_CTX:
            return cardinal(n)
        return "the " + ordinal(n)
    if len(core) <= 5:
        return _spell_letters(core) + ("s" if plural else "")
    return w


def _expand_acronyms(text: str) -> str:
    text = re.sub(r"\b(?:[A-Z]\.){2,}", lambda m: " " + _spell_letters(m[0]) + " ", text)
    text = re.sub(r"\b[A-Z]\.(?=\s+[A-Z][a-z]|\s+[A-Z]\.)", lambda m: " " + _spell_letters(m[0][0]) + " ", text)
    return re.sub(r"\b[A-Z]{2,}s?\b", _acronym, text)


def _clean_punct(text: str) -> str:
    text = text.replace("...", ". ")
    text = re.sub(r"[()\[\]{}]", ",", text)
    text = text.replace('"', " ")
    text = re.sub(r"\s-+\s|\s-+(?=[A-Za-z])|(?<=[A-Za-z.,!?])-+\s", ", ", text)  # Gedankenstrich -> Komma-Pause
    text = re.sub(r"(?<=\w)-+(?=\w)", " ", text)                                  # Bindestrich im Wort -> Leerzeichen
    text = re.sub(r"(?<![A-Za-z])'+|'+(?![A-Za-z])", " ", text)                    # Apostroph nur zwischen Buchstaben
    text = re.sub(r"[^A-Za-z',.?!;:\s]", " ", text)
    text = re.sub(r"\s+([,.?!;:])", r"\1", text)

    def merge(m):  # Satzzeichenfolge -> ein Zeichen (. ? ! vor : ; vor ,)
        run = m[0]
        for c in "?!.:;,":
            if c in run:
                return c
        return run
    text = re.sub(r"[,.?!;:]{2,}", merge, text)
    text = re.sub(r"^[,.?!;:\s]+", "", text)
    text = re.sub(r"([,.?!;:])(?=[A-Za-z])", r"\1 ", text)
    return re.sub(r"\s+", " ", text).strip()


def _capitalize_sentences(text: str) -> str:
    return re.sub(r"(^|[.?!]\s+)([a-z])", lambda m: m[1] + m[2].upper(), text)


def normalize(text: str) -> str:
    """Beliebiger englischer Text -> sprechbarer Text (Wörter + ``, . ? ! ; :``). Leerer/unsprechbarer Text -> ``""``."""
    if not text:
        return ""
    t = _prep_chars(text)
    t = _URL.sub(_speak_url, t)
    t = _fold_ascii(t)
    letters = [c for c in t if c.isalpha()]
    if len(letters) > 12 and sum(c.isupper() for c in letters) > 0.8 * len(letters):
        t = t.lower()  # ganze Überschrift in Großbuchstaben: keine Akronym-Buchstabierung
    t = re.sub(r"\band/or\b", "and or", t, flags=re.I)
    t = _expand_abbreviations(t)
    t = _expand_numbers(t)
    for k, v in _SYMBOLS.items():
        t = t.replace(k, v)
    t = t.replace("%", " percent ").replace("/", " ")
    t = _expand_acronyms(t)
    t = _clean_punct(t)
    return _capitalize_sentences(t)
