"""Tests für stimme.text.stt_norm (STT-Ziele)."""
from __future__ import annotations

import re
import time

import pytest

from stimme.text.stt_norm import normalize_transcript as nt


@pytest.mark.parametrize("src,expected", [
    ("Hallo Welt!", "hallo welt"),
    ("Das kostet 5,99 €.", "das kostet fünf euro neunundneunzig"),
    ("Am 3. Mai 2020 um 14:30 Uhr", "am dritten mai zweitausendzwanzig um vierzehn uhr dreißig"),
    ("Im Jahr 1989 fiel die Mauer.", "im jahr neunzehnhundertneunundachtzig fiel die mauer"),
    ("Das ist z. B. wichtig (siehe Abb. 3).", "das ist zum beispiel wichtig siehe abbildung drei"),
    ("Straße, Übung, Öl, Äpfel", "straße übung öl äpfel"),
    ("STRASSE", "strasse"),
    ("Baden-Württemberg", "baden württemberg"),
    ("geht's", "gehts"),
    ("Café naïve Zoë", "cafe naive zoe"),
    ("\n\t  mehrfach   Leerzeichen \n", "mehrfach leerzeichen"),
    ("", ""),
    ("1.234.567", "eine million zweihundertvierunddreißigtausendfünfhundertsiebenundsechzig"),
    ("50 % und 20 °C", "fünfzig prozent und zwanzig grad celsius"),
    ("Der BMW fährt.", "der be em we fährt"),
    ("J. K. Rowling", "jot ka rowling"),
    ("Die NATO tagt in den USA.", "die nato tagt in den u es a"),
    ("<b>fett</b> &amp; so", "fett so"),
    ("Привет мир 你好", ""),
    ("[12] Quelle", "quelle"),
    ("wie im Text 'n Satz", "wie im text n satz"),
    ("İstanbul", "istanbul"),
])
def test_cases(src, expected):
    assert nt(src) == expected


@pytest.mark.parametrize("src", [
    "Hallo 😀 Welt 🌍", "x² + y² = z²", "€ £ $ ¥", "§ 5 Abs. 2", "– — ‒ …", "Ωmega αβγ", "ﬁ ligature ǆ", "ä ö ü",
    "Ünï̈cödé 123", "==Geschichte==", "{{Infobox}}", "[[Link|Text]]", "''kursiv'' '''fett'''", "ÀÉÎÕÜ", "ǅ",
    "Tel.: +49 (0) 30 / 123-45", "http://a.b/c?d=e#f", "a@b.c", "1/2 3/4 ½", "10:30:15", "\x00\x01\x02\x7f",
])
def test_output_charset_is_strict(src):
    out = nt(src)
    assert re.fullmatch(r"[a-zäöüß]*(?: [a-zäöüß]+)*", out), repr(out)


def test_umlauts_are_composed_forms():
    assert nt("Müller") == "müller"


def test_idempotent_on_own_output():
    for s in ["Das kostet 5,99 €.", "Am 3. Mai.", "der BMW"]:
        assert nt(nt(s)) == nt(s)


def test_already_clean_text_unchanged():
    s = "das ist ein einfacher satz mit ä ö ü und ß"
    assert nt(s) == s


def test_robust_on_garbage():
    assert isinstance(nt("\ud800"), str)  # unpaarige Surrogate
    assert nt("." * 1000) == ""
    assert nt("a" * 10000) == "a" * 10000


def test_throughput_at_least_50k_chars_per_second():
    text = ("Der Breslauer Fußballverein 1906 e. V. (Kurzname Breslauer FV 06) war ein Fußballverein aus Breslau, "
            "Schlesien. Am 6. Juni 1906 wurde der Verein gegründet; 6.000 Zuschauer kamen. ") * 40
    nt(text)  # Warmlauf (Lexika laden)
    t = time.time()
    n = 0
    for _ in range(5):
        nt(text)
        n += len(text)
    cps = n / (time.time() - t)
    assert cps >= 50_000, f"{cps:.0f} Zeichen/s"
