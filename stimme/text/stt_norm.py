"""Transkript-Normalisierung für STT-Trainingsziele und LM-Korpus.

Ergebnis: nur a–z, ä, ö, ü, ß und einfache Leerzeichen, alles klein.
(Besitzer: Text-Agent; Signatur ist stabil, Implementierung darf verbessert werden.)
"""
from __future__ import annotations

import re
import unicodedata

_KEEP = set("äöüß")
_WS = re.compile(r"\s+")


def _base_char(ch: str) -> str:
    if ch in _KEEP or ("a" <= ch <= "z"):
        return ch
    base = "".join(c for c in unicodedata.normalize("NFKD", ch) if not unicodedata.combining(c))
    return base if len(base) == 1 and "a" <= base <= "z" else " "


def normalize_transcript(text: str) -> str:
    try:  # Zahlen, Abkürzungen usw. ausschreiben, sobald das TTS-Frontend vorhanden ist
        from stimme.text.normalize import normalize

        text = normalize(text)
    except Exception:
        pass
    text = unicodedata.normalize("NFC", text).lower()
    return _WS.sub(" ", "".join(_base_char(ch) for ch in text)).strip()
