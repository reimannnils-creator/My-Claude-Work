"""Tests für stimme.text.numbers (Zahlen → Wörter)."""
from __future__ import annotations

import pytest

from stimme.text import numbers as N


@pytest.mark.parametrize("n,expected", [
    (0, "null"), (1, "eins"), (2, "zwei"), (7, "sieben"), (10, "zehn"), (11, "elf"), (12, "zwölf"),
    (13, "dreizehn"), (16, "sechzehn"), (17, "siebzehn"), (19, "neunzehn"), (20, "zwanzig"),
    (21, "einundzwanzig"), (30, "dreißig"), (42, "zweiundvierzig"), (99, "neunundneunzig"),
    (100, "hundert"), (101, "hunderteins"), (111, "hundertelf"), (200, "zweihundert"),
    (365, "dreihundertfünfundsechzig"), (999, "neunhundertneunundneunzig"), (1000, "tausend"),
    (1001, "tausendeins"), (1100, "tausendeinhundert"), (2021, "zweitausendeinundzwanzig"),
    (10000, "zehntausend"), (123456, "hundertdreiundzwanzigtausendvierhundertsechsundfünfzig"),
    (1_000_000, "eine Million"), (2_000_000, "zwei Millionen"),
    (2_500_000, "zwei Millionen fünfhunderttausend"), (1_000_000_000, "eine Milliarde"),
    (3_000_000_000, "drei Milliarden"), (10 ** 12, "eine Billion"), (-5, "minus fünf"),
])
def test_cardinal(n, expected):
    assert N.cardinal(n) == expected


@pytest.mark.parametrize("n,one,expected", [
    (1, "ein", "ein"), (1, "eine", "eine"), (21, "ein", "einundzwanzig"), (101, "ein", "hundertein"),
    (1001, "eine", "tausendeine"), (1_000_001, "ein", "eine Million ein"),
])
def test_cardinal_one_forms(n, one, expected):
    assert N.cardinal(n, one) == expected


@pytest.mark.parametrize("n,ending,expected", [
    (1, "e", "erste"), (2, "en", "zweiten"), (3, "en", "dritten"), (3, "e", "dritte"), (4, "e", "vierte"),
    (7, "en", "siebten"), (8, "e", "achte"), (9, "er", "neunter"), (12, "e", "zwölfte"), (19, "e", "neunzehnte"),
    (20, "e", "zwanzigste"), (21, "en", "einundzwanzigsten"), (30, "e", "dreißigste"), (100, "e", "hundertste"),
    (101, "en", "hundertersten"), (1000, "e", "tausendste"), (2021, "e", "zweitausendeinundzwanzigste"),
    (1, "", "erst"), (3, "es", "drittes"), (5, "em", "fünftem"),
])
def test_ordinal(n, ending, expected):
    assert N.ordinal(n, ending) == expected


@pytest.mark.parametrize("n,expected", [
    (1100, "elfhundert"), (1500, "fünfzehnhundert"), (1789, "siebzehnhundertneunundachtzig"),
    (1900, "neunzehnhundert"), (1989, "neunzehnhundertneunundachtzig"), (1905, "neunzehnhundertfünf"),
    (2000, "zweitausend"), (2021, "zweitausendeinundzwanzig"), (2099, "zweitausendneunundneunzig"),
    (1000, "tausend"),
])
def test_year(n, expected):
    assert N.year(n) == expected


@pytest.mark.parametrize("a,b,expected", [
    ("3", "14", "drei Komma eins vier"), ("0", "5", "null Komma fünf"), ("1", "25", "eins Komma zwei fünf"),
    ("10", "05", "zehn Komma null fünf"),
])
def test_decimal(a, b, expected):
    assert N.decimal(a, b) == expected


@pytest.mark.parametrize("num,den,expected", [
    (1, 2, "ein halb"), (1, 3, "ein Drittel"), (2, 3, "zwei Drittel"), (3, 4, "drei Viertel"), (1, 4, "ein Viertel"),
    (5, 8, "fünf Achtel"), (1, 10, "ein Zehntel"), (2, 11, "zwei Elftel"), (1, 100, "ein Hundertstel"),
])
def test_fraction(num, den, expected):
    assert N.fraction(num, den) == expected


@pytest.mark.parametrize("s,expected", [
    ("030", "null drei null"), ("1234", "eins zwei drei vier"), ("0 7", "null sieben"),
])
def test_digits(s, expected):
    assert N.digits(s) == expected


@pytest.mark.parametrize("s,value", [
    ("I", 1), ("IV", 4), ("IX", 9), ("XIV", 14), ("XL", 40), ("MCMXC", 1990), ("MMXXI", 2021),
    ("IIII", None), ("IC", None), ("", None), ("ABC", None),
])
def test_roman(s, value):
    assert N.roman_to_int(s) == value


def test_cardinal_huge_falls_back_to_digits():
    assert N.cardinal(10 ** 30).startswith("eins null")


def test_unicode_fractions():
    assert N.UNICODE_FRACTIONS["½"] == (1, 2)
    assert N.UNICODE_FRACTIONS["¾"] == (3, 4)
