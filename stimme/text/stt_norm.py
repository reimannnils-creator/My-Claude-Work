"""Transkript-Normalisierung für STT-Trainingsziele und LM-Korpus.

Ergebnis: nur a–z, ä, ö, ü, ß und einfache Leerzeichen, alles klein.
(Besitzer: Text-Agent; Signatur ist stabil, Implementierung darf verbessert werden.)

Ablauf: ``normalize()`` (Zahlen, Datum, Uhrzeit, Währung, Einheiten, Abkürzungen, Symbole → Wörter) →
Akronyme und Initialen als gesprochene Buchstabennamen („BMW“ → „be em we“) → klein → alles außer a–z äöüß
zu Leerzeichen (Bindestriche trennen Wörter, Apostrophe verbinden: „geht's“ → „gehts“).
"""
from __future__ import annotations

import re
import unicodedata
from functools import lru_cache
from pathlib import Path

from stimme.text.normalize import LETTER_WORDS, normalize

_KEEP = set("äöüß")
_WS = re.compile(r"\s+")
_TAGS = re.compile(r"<[^<>\n]{0,200}>|&[a-z]{2,8};|\{\{[^{}]{0,300}\}\}|\[\[|\]\]|'{2,}")
_ACRONYM = re.compile(r"(?<![^\W\d_])([A-ZÄÖÜ]{2,}|[A-ZÄÖÜ])(?![^\W\d_])")
_APOS = re.compile(r"(?<=[^\W\d_])['’‘`´](?=[^\W\d_])")


class _Table(dict):
    """Zeichentabelle für ``str.translate``: Buchstaben bleiben, Akzente fallen weg, alles andere wird Leerzeichen."""

    def __missing__(self, key: int) -> str:
        ch = chr(key)
        low = ch.lower()
        if len(low) == 1 and ("a" <= low <= "z" or low in _KEEP):
            res = low
        else:
            base = "".join(c for c in unicodedata.normalize("NFKD", low) if not unicodedata.combining(c))
            res = base if base and all("a" <= c <= "z" for c in base) and len(base) <= 3 else " "
        self[key] = res
        return res


_TABLE = _Table()


@lru_cache(maxsize=1)
def _pronounced() -> frozenset[str]:
    path = Path(__file__).parent / "data" / "acronyms_pronounced_de.txt"
    if not path.exists():
        return frozenset()
    return frozenset(ln.strip().lower() for ln in path.read_text(encoding="utf-8").splitlines()
                     if ln.strip() and not ln.startswith("#"))


def _spell_acronym(m: re.Match) -> str:
    tok = m.group(1)
    low = tok.lower()
    if len(tok) > 1:
        # Echte (großgeschriebene) Wörter nicht buchstabieren: Wortliste/Lexikon des G2P entscheidet
        from stimme.text import g2p

        if low in _pronounced() or (g2p._vocab().get(low, 0) >= 5 and len(low) > 2) or len(tok) > 6:
            return low
    return " " + " ".join(LETTER_WORDS.get(c.lower(), c.lower()) for c in tok) + " "


def normalize_transcript(text: str) -> str:
    """Beliebigen Text → STT-Ziel (klein, nur a–z äöüß + Leerzeichen, Ziffern/Abkürzungen ausgeschrieben)."""
    if not text:
        return ""
    if "<" in text or "&" in text or "{" in text or "[[" in text or "''" in text:
        text = _TAGS.sub(" ", text)
    try:
        text = normalize(text)
    except Exception:  # robust gegen unerwartete Eingaben (Normalisierung darf den STT-Pfad nie abbrechen)
        pass
    if _ACRONYM.search(text):
        text = _ACRONYM.sub(_spell_acronym, text)
    text = _APOS.sub("", text)
    return _WS.sub(" ", text.translate(_TABLE)).strip()
