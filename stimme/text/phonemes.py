"""Phoneminventar des Standarddeutschen für das TTS-Frontend.

WICHTIG: Die Reihenfolge von ``SYMBOLS`` ist in trainierte Modelle eingebrannt. Bestehende Einträge dürfen
nie umsortiert, entfernt oder eingefügt werden – neue Symbole nur **am Ende** anhängen (und
``N_SYMBOLS`` damit bewusst erhöhen). Ein Test (``tests/test_text_phonemes.py``) prüft die Prüfsumme.

Entwurfsentscheidungen (Begründung siehe ``docs/TEXT_FRONTEND.md``):

* Ein Symbol = ein Python-String; Länge (``ː``) gehört zum Vokalsymbol (``aː`` ≠ ``a``).
* Affrikaten ``pf ts tʃ dʒ`` sind **eigene Symbole** (eine Dauer, ein CTC-Token, kürzere Sequenzen).
* Diphthonge ``aɪ aʊ ɔʏ`` sind eigene Symbole.
* Keine silbischen Konsonanten: ``-en`` wird ``ə n`` (der Dauer-Prädiktor lernt die Reduktion), ``-er`` ist ``ɐ``.
* Kurze gespannte Vokale ``i y u e ø o`` für unbetonte Silben in Fremdwörtern (Büro, Politik, Kino).
* ``ʔ`` (Glottalverschluss) steht vor vokalischem Wort-/Morphemanfang.
* ``ˈ`` (Hauptbetonung) / ``ˌ`` (Nebenbetonung) stehen vor der betonten Silbe.
* Pausen-/Satzzeichen ``, . ? ! ; : -`` sind eigene Symbole, ``<sp>`` markiert Wortgrenzen.
"""
from __future__ import annotations

import hashlib

PAD_TOKEN = "<pad>"
UNK_TOKEN = "<unk>"
SP_TOKEN = "<sp>"

# Feste Reihenfolge! (nur am Ende erweitern)
SYMBOLS: list[str] = [
    # 0-2: Spezial
    "<pad>", "<unk>", "<sp>",
    # 3-9: Pausen-/Satzzeichen
    ",", ".", "?", "!", ";", ":", "-",
    # 10-12: Betonung, Glottalverschluss
    "ˈ", "ˌ", "ʔ",
    # 13-18: Plosive
    "p", "b", "t", "d", "k", "g",
    # 19-27: Frikative
    "f", "v", "s", "z", "ʃ", "ʒ", "ç", "x", "h",
    # 28-33: Nasale, Liquide, Approximant
    "m", "n", "ŋ", "l", "ʁ", "j",
    # 34-37: Affrikaten
    "pf", "ts", "tʃ", "dʒ",
    # 38-45: lange Vokale
    "iː", "yː", "uː", "eː", "øː", "oː", "ɛː", "aː",
    # 46-54: kurze (ungespannte) Vokale, Schwa, vokalisches r
    "ɪ", "ʏ", "ʊ", "ɛ", "œ", "ɔ", "a", "ə", "ɐ",
    # 55-60: kurze gespannte Vokale (unbetont, Fremdwörter)
    "i", "y", "u", "e", "ø", "o",
    # 61-63: Diphthonge
    "aɪ", "aʊ", "ɔʏ",
]

N_SYMBOLS: int = len(SYMBOLS)
PAD: int = 0
UNK: int = SYMBOLS.index(UNK_TOKEN)
SP: int = SYMBOLS.index(SP_TOKEN)

SYMBOL_TO_ID: dict[str, int] = {s: i for i, s in enumerate(SYMBOLS)}
ID_TO_SYMBOL: dict[int, str] = {i: s for i, s in enumerate(SYMBOLS)}
assert len(SYMBOL_TO_ID) == N_SYMBOLS, "Doppelte Symbole im Inventar"

PUNCT: tuple[str, ...] = (",", ".", "?", "!", ";", ":", "-")
# IDs der Pausen-/Satzzeichen-Symbole und der Wortgrenze (z. B. für Dauer-/Pausenstatistik)
PUNCT_IDS: frozenset[int] = frozenset(SYMBOLS.index(p) for p in PUNCT)
PAUSE_IDS: frozenset[int] = PUNCT_IDS | {SYMBOLS.index(SP_TOKEN)}
STRESS_IDS: frozenset[int] = frozenset(SYMBOLS.index(p) for p in ("ˈ", "ˌ"))
STRESS_PRIMARY = "ˈ"
STRESS_SECONDARY = "ˌ"
GLOTTAL = "ʔ"

VOWELS_LONG = ("iː", "yː", "uː", "eː", "øː", "oː", "ɛː", "aː")
VOWELS_SHORT = ("ɪ", "ʏ", "ʊ", "ɛ", "œ", "ɔ", "a", "ə", "ɐ", "i", "y", "u", "e", "ø", "o")
DIPHTHONGS = ("aɪ", "aʊ", "ɔʏ")
VOWELS: frozenset[str] = frozenset(VOWELS_LONG + VOWELS_SHORT + DIPHTHONGS)
CONSONANTS: frozenset[str] = frozenset(
    ["p", "b", "t", "d", "k", "g", "f", "v", "s", "z", "ʃ", "ʒ", "ç", "x", "h", "m", "n", "ŋ", "l", "ʁ", "j",
     "pf", "ts", "tʃ", "dʒ", "ʔ"]
)

# Prüfsumme der Reihenfolge (Regressionsschutz gegen versehentliches Umsortieren)
SYMBOLS_SHA1: str = hashlib.sha1("\n".join(SYMBOLS).encode("utf-8")).hexdigest()

# Längste Symbollänge in Zeichen (für die gierige Zerlegung von IPA-Zeichenketten)
_MAXLEN = max(len(s) for s in SYMBOLS if not s.startswith("<"))
_PARSEABLE = {s for s in SYMBOLS if not s.startswith("<")}


def encode(symbols: list[str]) -> list[int]:
    """Symbole → IDs; unbekannte Symbole werden zu ``<unk>``."""
    return [SYMBOL_TO_ID.get(s, UNK) for s in symbols]


def decode(ids: list[int], skip_pad: bool = True) -> list[str]:
    """IDs → Symbole (``<pad>`` optional ausgelassen)."""
    out = []
    for i in ids:
        if skip_pad and i == PAD:
            continue
        out.append(ID_TO_SYMBOL.get(int(i), UNK_TOKEN))
    return out


def decode_str(ids: list[int]) -> str:
    """IDs → lesbare IPA-Zeichenkette (``<sp>`` als Leerzeichen, Symbole direkt aneinander)."""
    return "".join(" " if s == SP_TOKEN else s for s in decode(ids))


def parse_ipa(text: str) -> list[str]:
    """Zerlegt eine IPA-Zeichenkette gierig (längstes Symbol zuerst) in Inventarsymbole.

    Leerzeichen trennen Symbole (und werden ignoriert), ``_`` entspricht ``<sp>``.
    Unbekannte Zeichen lösen ``ValueError`` aus (Lexikonfehler sollen laut sein).
    """
    out: list[str] = []
    i, n = 0, len(text)
    while i < n:
        ch = text[i]
        if ch == " ":
            i += 1
            continue
        if ch == "_":
            out.append(SP_TOKEN)
            i += 1
            continue
        for ln in range(min(_MAXLEN, n - i), 0, -1):
            cand = text[i:i + ln]
            if cand in _PARSEABLE:
                out.append(cand)
                i += ln
                break
        else:
            raise ValueError(f"Unbekanntes Phonemzeichen {ch!r} in {text!r}")
    return out
