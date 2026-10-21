"""Englisches TTS-Frontend (Zeichenebene): ``normalize`` + ``symbols`` + ``text_to_ids``."""
from __future__ import annotations

from stimme.text.en import symbols
from stimme.text.en.normalize import normalize
from stimme.text.en.symbols import N_SYMBOLS, SYMBOLS, SYMBOLS_SHA1  # noqa: F401


def to_chars(normalized_text: str) -> str:
    """Normalisierten Text auf das Inventar abbilden (Kleinbuchstaben, nur ``a-z ' , . ? ! ; : -`` und Leerzeichen)."""
    t = "".join(ch if ch in symbols.SYMBOL_TO_ID or ch == " " else " " for ch in normalized_text.lower())
    return " ".join(t.split())


def text_to_ids(text: str) -> list[int]:
    """Rohtext -> Symbol-IDs (ohne Rand-``<sp>``); ``wrap_ids`` ergänzt diese wie im deutschen Pfad."""
    return symbols.encode(to_chars(normalize(text)))
