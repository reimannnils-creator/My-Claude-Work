"""Symbolinventar des englischen TTS-Frontends (Zeichenebene, ohne Aussprachewörterbuch).

Die ersten zehn IDs sind identisch zum deutschen Inventar (``<pad>``, ``<unk>``, ``<sp>``, ``, . ? ! ; : -``), damit
Pausen-/Wortgrenzlogik (``<sp>`` = ID 2, ``PUNCT_IDS``) und Warmstart-Gewichte der Sonderzeichen übereinstimmen.
Danach folgen der Apostroph und die Buchstaben a–z. Die Aussprache lernt das Modell aus den Buchstabenfolgen.

WICHTIG: Die Reihenfolge ist in trainierte Modelle eingebrannt – nur am Ende erweitern (Prüfsumme ``SYMBOLS_SHA1``).
"""
from __future__ import annotations

import hashlib

SYMBOLS: list[str] = ["<pad>", "<unk>", "<sp>", ",", ".", "?", "!", ";", ":", "-", "'"] + list("abcdefghijklmnopqrstuvwxyz")
N_SYMBOLS: int = len(SYMBOLS)
PAD: int = 0
UNK: int = 1
SP: int = 2
SYMBOL_TO_ID: dict[str, int] = {s: i for i, s in enumerate(SYMBOLS)}
PUNCT: tuple[str, ...] = (",", ".", "?", "!", ";", ":", "-")
PUNCT_IDS: frozenset[int] = frozenset(SYMBOL_TO_ID[p] for p in PUNCT)
PAUSE_IDS: frozenset[int] = PUNCT_IDS | {SP}
STRESS_IDS: frozenset[int] = frozenset()  # keine Betonungszeichen im Zeichen-Frontend
SYMBOLS_SHA1: str = hashlib.sha1("\n".join(SYMBOLS).encode("utf-8")).hexdigest()

# Reihenfolge-Schutz: Buchstaben a-z liegen auf 11..36
assert SYMBOL_TO_ID["a"] == 11 and SYMBOL_TO_ID["z"] == 36 and N_SYMBOLS == 37


def encode(text: str) -> list[int]:
    """Bereits normalisierten Text (nur Inventarzeichen, Leerzeichen = Wortgrenze) in IDs umsetzen; Unbekanntes -> ``<unk>``."""
    out: list[int] = []
    for ch in text.lower():
        out.append(SP if ch == " " else SYMBOL_TO_ID.get(ch, UNK))
    return out


def decode_str(ids: list[int]) -> str:
    return "".join(" " if i == SP else SYMBOLS[i] for i in ids if i != PAD and i < N_SYMBOLS)
