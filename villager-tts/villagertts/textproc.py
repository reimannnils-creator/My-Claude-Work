"""Text front-end: markup, normalisation, number expansion, tokenisation."""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field

# ---------------------------------------------------------------- data classes


@dataclass
class Word:
    text: str                       # as written (case kept)
    punct: str = ""                 # punctuation that directly follows
    caps: bool = False              # ALL CAPS (shouting)
    emph: bool = False              # *emphasis*


@dataclass
class Item:
    """One element of the parsed input."""
    kind: str                       # "phrase" | "event" | "pause" | "mod"
    words: list[Word] = field(default_factory=list)   # for "phrase"
    name: str = ""                  # event name / modifier key
    value: float = 0.0              # pause seconds / modifier value
    end: str = ""                   # terminal punctuation of a phrase: . ! ? , ; : …


EVENT_NAMES = {"ambient", "yes", "no", "hurt", "death", "trade", "celebrate", "hmm",
               "ja", "nein", "aua", "tod", "handel"}
_EVENT_ALIASES = {"hmm": "ambient", "ja": "yes", "nein": "no", "aua": "hurt", "tod": "death",
                  "handel": "trade"}

# ----------------------------------------------------------------- markup parse

_TAG = re.compile(r"\[\s*([A-Za-zÄÖÜäöüß]+)(?:\s+([^\]]*?))?\s*\]")


def parse(text: str, lang: str = "auto") -> list[Item]:
    """Split ``text`` into phrases, events, pauses and prosody modifiers."""
    items: list[Item] = []
    pos = 0
    for m in _TAG.finditer(text):
        _add_text(items, text[pos:m.start()], lang)
        name = m.group(1).lower()
        arg = (m.group(2) or "").strip()
        if name in EVENT_NAMES:
            items.append(Item("event", name=_EVENT_ALIASES.get(name, name),
                              value=_num(arg, -1.0)))
        elif name in ("pause", "pausa"):
            items.append(Item("pause", value=_duration(arg, 0.4)))
        elif name in ("pitch", "speed", "tempo", "volume", "energy", "ton", "tonhöhe"):
            key = {"tempo": "speed", "ton": "pitch", "tonhöhe": "pitch"}.get(name, name)
            items.append(Item("mod", name=key, value=_num(arg, 0.0)))
        elif name in ("reset", "normal"):
            items.append(Item("mod", name="reset"))
        else:
            _add_text(items, m.group(0), lang)      # unknown tag: treat as plain text
        pos = m.end()
    _add_text(items, text[pos:], lang)
    return items


def _num(s: str, default: float) -> float:
    try:
        v = float(s.replace(",", ".").replace("+", ""))
    except ValueError:
        return default
    return v if v == v and abs(v) != float("inf") else default


def _duration(s: str, default: float) -> float:
    m = re.match(r"^\s*([0-9]*[.,]?[0-9]+)\s*(ms|s)?\s*$", s)
    if not m:
        return default
    v = float(m.group(1).replace(",", "."))
    unit = m.group(2) or ("ms" if v >= 20 else "s")
    return v / 1000.0 if unit == "ms" else v


# ---------------------------------------------------------------- text → phrases

_URL = re.compile(r"(https?://\S+|www\.\S+|\S+@\S+\.\S+)")
_EMOJI = re.compile("[\U0001F000-\U0001FFFF☀-➿️‍]")
_WORD = re.compile(r"[A-Za-zÀ-ÖØ-öø-ÿ0-9]+(?:['’][A-Za-zÀ-ÖØ-öø-ÿ]+)?|[.!?…,;:]+|[—–]|\n+")


def _add_text(items: list[Item], text: str, lang: str) -> None:
    text = normalize(text, lang)
    if not text.strip():
        return
    words: list[Word] = []

    def flush(end: str) -> None:
        nonlocal words
        if words:
            items.append(Item("phrase", words=words, end=end))
        elif end and items and items[-1].kind == "phrase" and not items[-1].end:
            items[-1].end = end
        words = []

    for tok in _WORD.findall(text):
        if tok[0] == "\n":
            if words:
                flush(".")
            items.append(Item("pause", value=0.25))
        elif tok[0] in ".!?…,;:":
            end = _punct_class(tok)
            if words:
                words[-1].punct = tok
            flush(end)
        elif tok in "—–":
            if words:
                words[-1].punct = ","
            flush(",")
        else:
            w = Word(tok)
            letters = [c for c in tok if c.isalpha()]
            w.caps = len(letters) >= 2 and all(c.isupper() for c in letters)
            words.append(w)
    flush("")


def _punct_class(tok: str) -> str:
    if "…" in tok or tok.startswith(".."):
        return "…"
    if "?" in tok:
        return "?"
    if "!" in tok:
        return "!"
    return tok[0]


def normalize(text: str, lang: str = "auto") -> str:
    text = unicodedata.normalize("NFC", text)
    text = _URL.sub(" ", text)
    text = _EMOJI.sub(" ", text)
    text = text.replace("&", " und " if _is_de(text, lang) else " and ")
    text = text.replace("%", " Prozent " if _is_de(text, lang) else " percent ")
    text = text.replace("+", " plus ").replace("=", " ")
    text = re.sub(r"[\"“”„«»()\[\]{}<>*_~`^|\\/#]", " ", text)
    de = _is_de(text, lang)
    text = re.sub(r"(?<=\d)[.,](?=\d)", "§", text)
    text = re.sub(r"(?<!\w)-?\d+(?:§\d+)?", lambda m: _expand_number(m.group(0), de), text)
    text = text.replace("§", " ")
    text = re.sub(r"[ \t\r\f\v]+", " ", text)
    return text


def _is_de(text: str, lang: str) -> bool:
    return (detect_lang(text) if lang == "auto" else lang) == "de"


# --------------------------------------------------------------- language guess

_DE_HINTS = {"der", "die", "das", "und", "ist", "nicht", "ich", "du", "wir", "ihr", "sie", "ein",
             "eine", "zu", "mit", "von", "den", "dem", "auf", "für", "auch", "es", "sich", "aber",
             "wie", "was", "wo", "hallo", "guten", "tag", "danke", "bitte", "ja", "nein", "mein",
             "dein", "wer", "hier", "dort", "kein", "noch", "wenn", "dann", "oder", "bin", "hast",
             "habe", "haben", "kann", "will", "muss", "gut", "sehr", "heute", "dorf", "smaragde"}
_EN_HINTS = {"the", "and", "is", "not", "i", "you", "we", "they", "a", "an", "to", "with", "of",
             "on", "for", "also", "it", "but", "how", "what", "where", "hello", "good", "thanks",
             "please", "yes", "no", "my", "your", "who", "here", "there", "have", "has", "can",
             "will", "must", "very", "today", "village", "emerald", "emeralds", "trade", "that",
             "this", "are", "was", "be"}


def detect_lang(text: str) -> str:
    if re.search(r"[äöüßÄÖÜ]", text):
        return "de"
    words = re.findall(r"[a-zäöüß]+", text.lower())
    de = sum(w in _DE_HINTS for w in words)
    en = sum(w in _EN_HINTS for w in words)
    return "de" if de > en else "en"


# ------------------------------------------------------------ number expansion

_DE_ONES = ["null", "eins", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun",
            "zehn", "elf", "zwölf", "dreizehn", "vierzehn", "fünfzehn", "sechzehn", "siebzehn",
            "achtzehn", "neunzehn"]
_DE_TENS = ["", "", "zwanzig", "dreißig", "vierzig", "fünfzig", "sechzig", "siebzig", "achtzig",
            "neunzig"]
_EN_ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
            "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen",
            "eighteen", "nineteen"]
_EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]


def _de_below_1000(n: int, attributive: bool = False) -> str:
    out = ""
    if n >= 100:
        out += _DE_ONES[n // 100].replace("eins", "ein") + "hundert"
        n %= 100
    if n == 0:
        return out
    if n < 20:
        s = _DE_ONES[n]
        return out + (s if not (attributive and n == 1) else "ein")
    t, o = divmod(n, 10)
    return out + ((_DE_ONES[o].replace("eins", "ein") + "und") if o else "") + _DE_TENS[t]


def _en_below_1000(n: int) -> str:
    parts = []
    if n >= 100:
        parts.append(_EN_ONES[n // 100] + " hundred")
        n %= 100
    if n:
        if n < 20:
            parts.append(_EN_ONES[n])
        else:
            t, o = divmod(n, 10)
            parts.append(_EN_TENS[t] + (" " + _EN_ONES[o] if o else ""))
    return " ".join(parts)


def number_to_words(n: int, de: bool) -> str:
    if n < 0:
        return ("minus " if de else "minus ") + number_to_words(-n, de)
    if n == 0:
        return _DE_ONES[0] if de else _EN_ONES[0]
    if n >= 10**9:
        return " ".join((_DE_ONES if de else _EN_ONES)[int(d)] for d in str(n))
    chunks = []
    millions, rest = divmod(n, 10**6)
    thousands, units = divmod(rest, 1000)
    if de:
        if millions:
            chunks.append(("eine" if millions == 1 else _de_below_1000(millions)) + (" Million " if millions == 1 else " Millionen "))
        if thousands:
            chunks.append("tausend" if thousands == 1 else _de_below_1000(thousands, True) + "tausend")
        if units:
            chunks.append(_de_below_1000(units))
        return "".join(chunks).strip()
    if millions:
        chunks.append(_en_below_1000(millions) + " million")
    if thousands:
        chunks.append(_en_below_1000(thousands) + " thousand")
    if units:
        chunks.append(_en_below_1000(units))
    return " ".join(chunks)


def _expand_number(tok: str, de: bool) -> str:
    sign = ""
    if tok.startswith("-"):
        sign = "minus "
        tok = tok[1:]
    if "§" in tok:
        a, b = tok.split("§")
        digits = " ".join(number_to_words(int(d), de) for d in b)
        return f" {sign}{number_to_words(int(a), de)} {'Komma' if de else 'point'} {digits} "
    return f" {sign}{number_to_words(int(tok), de)} "
