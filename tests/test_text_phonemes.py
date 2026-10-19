"""Tests für das Phoneminventar (stimme.text.phonemes). Die Reihenfolge ist in Modelle eingebrannt!"""
from __future__ import annotations

import pytest

from stimme.text import phonemes as P

# Prüfsumme der festgelegten Reihenfolge. Ändert sich sie, ist jedes trainierte Modell inkompatibel!
EXPECTED_SHA1 = "e7bfb00360ff41de4fce81b91ca61823f218e401"


def test_inventory_frozen():
    assert P.N_SYMBOLS == 64
    assert P.SYMBOLS_SHA1 == EXPECTED_SHA1, "SYMBOLS wurde verändert – nur Anhängen am Ende ist erlaubt (dann Test bewusst anpassen)"


def test_special_symbols():
    assert P.PAD == 0 and P.SYMBOLS[0] == "<pad>"
    assert P.SYMBOLS[P.UNK] == "<unk>"
    assert P.SYMBOLS[P.SP] == "<sp>"
    assert (P.PAD, P.UNK, P.SP) == (0, 1, 2)


def test_symbols_unique_and_strings():
    assert len(set(P.SYMBOLS)) == len(P.SYMBOLS)
    assert all(isinstance(s, str) and s for s in P.SYMBOLS)


@pytest.mark.parametrize("sym,idx", [("<pad>", 0), (",", 3), (".", 4), ("?", 5), ("!", 6), (";", 7), (":", 8), ("-", 9),
                                     ("ˈ", 10), ("ˌ", 11), ("ʔ", 12), ("p", 13), ("ts", 35), ("aː", 45), ("aɪ", 61), ("ɔʏ", 63)])
def test_fixed_positions(sym, idx):
    assert P.SYMBOLS.index(sym) == idx


@pytest.mark.parametrize("sym", [",", ".", "?", "!", ";", ":", "-"])
def test_punctuation_symbols_present(sym):
    assert sym in P.SYMBOLS and sym in P.PUNCT


def test_every_real_symbol_is_categorised():
    cat = P.VOWELS | P.CONSONANTS | set(P.PUNCT) | {"ˈ", "ˌ", "<pad>", "<unk>", "<sp>"}
    assert set(P.SYMBOLS) == cat


def test_ids_helper_sets():
    assert P.SP in P.PAUSE_IDS and P.SYMBOLS.index(",") in P.PAUSE_IDS and P.PAD not in P.PAUSE_IDS
    assert all(P.SYMBOLS[i] in ("ˈ", "ˌ") for i in P.STRESS_IDS)


def test_encode_decode_roundtrip():
    syms = ["ˈ", "h", "aː", "l", "o", "<sp>", "v", "ɛ", "l", "t", "!"]
    ids = P.encode(syms)
    assert P.decode(ids) == syms
    assert P.decode_str(ids) == "ˈhaːlo vɛlt!"


def test_unknown_symbol_and_pad_handling():
    assert P.encode(["§"]) == [P.UNK]
    assert P.decode([0, 5, 0]) == ["?"]
    assert P.decode([0, 5], skip_pad=False) == ["<pad>", "?"]
    assert P.decode([999]) == ["<unk>"]


@pytest.mark.parametrize("text,expected", [
    ("kɔmˈpjuːtɐ", ["k", "ɔ", "m", "ˈ", "p", "j", "uː", "t", "ɐ"]),
    ("ts aɪ t", ["ts", "aɪ", "t"]),
    ("tʃ", ["tʃ"]), ("t ʃ", ["t", "ʃ"]), ("pfɛɐt", ["pf", "ɛ", "ɐ", "t"]), ("a_b", ["a", "<sp>", "b"]),
    ("ʔaʊs", ["ʔ", "aʊ", "s"]),
])
def test_parse_ipa(text, expected):
    assert P.parse_ipa(text) == expected


def test_parse_ipa_rejects_unknown():
    with pytest.raises(ValueError):
        P.parse_ipa("xyz§")
