"""Tests für stimme.text.normalize (TTS-Normalisierung)."""
from __future__ import annotations

import re
import time

import pytest

from stimme.text.normalize import normalize

DATES = [
    ("Am 3. Oktober feiern wir.", "Am dritten Oktober feiern wir."),
    ("Heute ist der 19.10.2026.", "Heute ist der neunzehnte Oktober zweitausendsechsundzwanzig."),
    ("Geboren am 01.02.1990 in Köln.", "Geboren am ersten Februar neunzehnhundertneunzig in Köln."),
    ("Am 20.10. kommt er.", "Am zwanzigsten Oktober kommt er."),
    ("Am 1. Mai, am 21. Juni und dem 3. Oktober.", "Am ersten Mai, am einundzwanzigsten Juni und dem dritten Oktober."),
    ("Der 3. Mai war schön.", "Der dritte Mai war schön."),
    ("Des 3. Januar gedenken wir.", "Des dritten Januar gedenken wir."),
    ("Am 3. Mai 2020 regnete es.", "Am dritten Mai zweitausendzwanzig regnete es."),
    ("Im 19. Jahrhundert.", "Im neunzehnten Jahrhundert."),
    ("Das 19. Jahrhundert war lang.", "Das neunzehnte Jahrhundert war lang."),
    ("Wir sind auf dem 1. Platz.", "Wir sind auf dem ersten Platz."),
    ("Der 2. Weltkrieg endete 1945.", "Der zweite Weltkrieg endete neunzehnhundertfünfundvierzig."),
    ("Die 1. Liga ist hart.", "Die erste Liga ist hart."),
    ("In der 5. Klasse lernt man viel.", "In der fünften Klasse lernt man viel."),
    ("Vom 1. bis 3. Mai ist geschlossen.", "Vom ersten bis dritten Mai ist geschlossen."),
    ("2026-10-19", "Neunzehnter Oktober zweitausendsechsundzwanzig"),
    ("Zum 31.12.99 kündigen.", "Zum einunddreißigsten Dezember neunzehnhundertneunundneunzig kündigen."),
    ("Zum 1.1.2000 gilt das.", "Zum ersten Januar zweitausend gilt das."),
]

TIMES = [
    ("Um 14:30 Uhr geht es los.", "Um vierzehn Uhr dreißig geht es los."),
    ("Um 9:05 Uhr.", "Um neun Uhr fünf."),
    ("Um 18.45 Uhr kommt er.", "Um achtzehn Uhr fünfundvierzig kommt er."),
    ("Um 12:00 Uhr.", "Um zwölf Uhr."),
    ("Um 1:00 Uhr nachts.", "Um ein Uhr nachts."),
    ("Um 0:30 Uhr.", "Um null Uhr dreißig."),
    ("Von 8 bis 17 Uhr geöffnet.", "Von acht bis siebzehn Uhr geöffnet."),
    ("Von 10-12 Uhr.", "Von zehn bis zwölf Uhr."),
    ("Um 23:59 geht er.", "Um dreiundzwanzig Uhr neunundfünfzig geht er."),
    ("Dauer 1:30 h.", "Dauer eine Stunde dreißig Minuten."),
    ("Endstand 3:1 für uns.", "Endstand drei zu eins für uns."),
    ("Es steht 25:23.", "Es steht fünfundzwanzig zu dreiundzwanzig."),
]

MONEY = [
    ("Das kostet 5,99 €.", "Das kostet fünf Euro neunundneunzig."),
    ("Das kostet 7,50 Euro.", "Das kostet sieben Euro fünfzig."),
    ("Nur 0,99 €.", "Nur neunundneunzig Cent."),
    ("Nur 1 Euro.", "Nur ein Euro."),
    ("Nur 1,00 €.", "Nur ein Euro."),
    ("Es sind 20 €.", "Es sind zwanzig Euro."),
    ("Es sind 20,- €.", "Es sind zwanzig Euro."),
    ("Das sind 1.299,00 €.", "Das sind tausendzweihundertneunundneunzig Euro."),
    ("Das sind 5 $.", "Das sind fünf Dollar."),
    ("Das sind $5.", "Das sind fünf Dollar."),
    ("Das sind € 5,50.", "Das sind fünf Euro fünfzig."),
    ("3,50 €/kg", "Drei Euro fünfzig pro Kilogramm"),
    ("Das kostet 2 Mrd. €.", "Das kostet zwei Milliarden Euro."),
    ("Das kostet 3,5 Mio. Euro.", "Das kostet drei Komma fünf Millionen Euro."),
    ("Der Preis beträgt 199 Euro.", "Der Preis beträgt hundertneunundneunzig Euro."),
    ("Es kostet 100 EUR.", "Es kostet hundert Euro."),
    ("Ich habe 5,5 Euro.", "Ich habe fünf Euro fünfzig."),
    ("Das kostet 12 ct.", "Das kostet zwölf Cent."),
]

UNITS = [
    ("20 °C", "zwanzig Grad Celsius"), ("-5 °C", "minus fünf Grad Celsius"), ("50 %", "fünfzig Prozent"),
    ("1 %", "ein Prozent"), ("3,5 %", "drei Komma fünf Prozent"), ("100%", "hundert Prozent"),
    ("120 km/h", "hundertzwanzig Kilometer pro Stunde"), ("2,5 km", "zwei Komma fünf Kilometer"),
    ("1 km", "ein Kilometer"), ("3 kg", "drei Kilogramm"), ("5 m²", "fünf Quadratmeter"),
    ("2 m³", "zwei Kubikmeter"), ("16 GB", "sechzehn Gigabyte"), ("4000 mAh", "viertausend Milliamperestunden"),
    ("1 h", "eine Stunde"), ("2 h", "zwei Stunden"), ("1 min", "eine Minute"), ("30 s", "dreißig Sekunden"),
    ("5 MHz", "fünf Megahertz"), ("3 l", "drei Liter"), ("250 ml", "zweihundertfünfzig Milliliter"),
    ("1 t", "eine Tonne"), ("2 kWh", "zwei Kilowattstunden"), ("9 V", "neun Volt"),
]

NUMBERS = [
    ("Es sind 1.000 Menschen.", "Es sind tausend Menschen."),
    ("Es sind 2000 Euro.", "Es sind zweitausend Euro."),
    ("Es sind 1.234.567 Einwohner.", "Es sind eine Million zweihundertvierunddreißigtausendfünfhundertsiebenundsechzig Einwohner."),
    ("Pi ist 3,14.", "Pi ist drei Komma eins vier."),
    ("Im Jahr 1989 fiel die Mauer.", "Im Jahr neunzehnhundertneunundachtzig fiel die Mauer."),
    ("1989 fiel die Mauer.", "Neunzehnhundertneunundachtzig fiel die Mauer."),
    ("Seit 2000 ist er dort.", "Seit zweitausend ist er dort."),
    ("Rund 1500 Besucher kamen.", "Rund tausendfünfhundert Besucher kamen."),
    ("1500 Meter lief er.", "Tausendfünfhundert Meter lief er."),
    ("Ich habe 25 Äpfel.", "Ich habe fünfundzwanzig Äpfel."),
    ("25 Äpfel liegen da.", "Fünfundzwanzig Äpfel liegen da."),
    ("Gleis 7 fährt ab.", "Gleis sieben fährt ab."),
    ("Platz 1 ist frei.", "Platz eins ist frei."),
    ("Ein Euro, eine Frau, 1 Mann, 1 Woche.", "Ein Euro, eine Frau, ein Mann, eine Woche."),
    ("Er ist 21.", "Er ist einundzwanzig."),
    ("Die 90er Jahre.", "Die neunziger Jahre."),
    ("Ein 5-jähriges Kind.", "Ein fünfjähriges Kind."),
    ("Das war 3-mal so viel.", "Das war dreimal so viel."),
    ("Von 1990-2000.", "Von neunzehnhundertneunzig bis zweitausend."),
    ("Das sind 3-4 Tage.", "Das sind drei bis vier Tage."),
    ("2 + 3 = 5", "Zwei plus drei gleich fünf"),
    ("5 - 3 = 2", "Fünf minus drei gleich zwei"),
    ("4 × 5", "Vier mal fünf"),
    ("Version 2.5.1", "Version zwei Punkt fünf Punkt eins"),
    ("1/2 Stunde", "Eine halbe Stunde"),
    ("3/4", "Drei Viertel"),
    ("½ Liter", "Ein halber Liter"),
    ("Tel. 030 123456", "Telefon null drei null, eins zwei drei vier fünf sechs"),
    ("+49 170 9876543", "Plus neunundvierzig, eins sieben null, neun acht sieben sechs fünf vier drei"),
    ("Der ICE 1234 fährt.", "Der ICE tausendzweihundertvierunddreißig fährt."),
    ("CO2 und H2O", "CO zwei und H zwei O"),
    ("Seite 1989 steht da.", "Seite tausendneunhundertneunundachtzig steht da."),
]

ABBREV = [
    ("z. B. heute", "zum Beispiel heute"), ("z.B. heute", "zum Beispiel heute"),
    ("Das gilt usw. auch.", "Das gilt und so weiter auch."),
    ("Er kam bzw. sie.", "Er kam beziehungsweise sie."),
    ("Das dauert ca. 5 Minuten.", "Das dauert circa fünf Minuten."),
    ("ggf. morgen", "gegebenenfalls morgen"), ("Dr. Müller", "Doktor Müller"),
    ("Prof. Dr. Schmidt", "Professor Doktor Schmidt"), ("Nr. 7", "Nummer sieben"),
    ("Hauptstr. 5", "Hauptstraße fünf"), ("Str. 5", "Straße fünf"),
    ("u. a. Berlin", "unter anderem Berlin"), ("d. h. morgen", "das heißt morgen"),
    ("Er sagt etc. und mehr.", "Er sagt et cetera und mehr."),
    ("evtl. später", "eventuell später"), ("inkl. Porto", "inklusive Porto"),
    ("St. Pauli", "Sankt Pauli"), ("Fr. Meier", "Frau Meier"), ("Hr. Meier", "Herr Meier"),
    ("S. 12", "Seite zwölf"), ("Abs. 2", "Absatz zwei"), ("Art. 3", "Artikel drei"),
    ("i. d. R. gut", "in der Regel gut"), ("o. ä.", "oder ähnliches."),
    ("Er heißt Max. Er kam.", "Er heißt Max. Er kam."),
    ("Es kostet max. 5 Euro.", "Es kostet maximal fünf Euro."),
    ("2 Mio. Menschen", "Zwei Millionen Menschen"), ("1 Mio. Euro", "Eine Million Euro"),
    ("v. Chr. und n. Chr.", "vor Christus und nach Christus."),
    ("Mwst. inklusive", "Mehrwertsteuer inklusive"), ("J. K. Rowling", "J K Rowling"),
    ("Dipl.-Ing. Weber", "Diplom-Ingenieur Weber"),
]

SYMBOLS = [
    ("Müller & Söhne", "Müller und Söhne"), ("A + B", "A plus B"), ("3 = 3", "Drei gleich drei"),
    ("info@beispiel.de", "info at beispiel Punkt de"), ("www.beispiel.de/seite", "www Punkt beispiel Punkt de Schrägstrich seite"),
    ("§ 5", "Paragraf fünf"), ("#1", "Nummer eins"), ("#wort", "Hashtag wort"),
    ("und/oder", "und oder"), ("©", "Copyright"), ("Hallo 😀 Welt", "Hallo Welt"),
    ("Hallo!!!", "Hallo!"), ("Was?!", "Was?"), ("Hallo...", "Hallo."), ("Ja... ich glaube", "Ja, ich glaube"),
    ("„Komm!“, sagte er.", "Komm! sagte er."), ("Er sagte: „Ja“.", "Er sagte: Ja."),
    ("Berlin (Deutschland) ist groß.", "Berlin, Deutschland, ist groß."),
    ("Das war schön [12].", "Das war schön."),
    ("Ein – wie ich finde – guter Plan.", "Ein - wie ich finde - guter Plan."),
    ("  viele   Leerzeichen  ", "viele Leerzeichen"), ("a b", "a b"),
    ("Café", "Café"), ("Привет Welt", "Welt"), ("», «", ""),
    ("• Äpfel\n• Birnen", "Äpfel, Birnen"), ("Absatz eins.\n\nAbsatz zwei.", "Absatz eins. Absatz zwei."),
    ("der Hund, die Katze; und: er", "der Hund, die Katze; und: er"),
    ("Ö-Norm", "Ö-Norm"), ("Baden-Württemberg", "Baden-Württemberg"),
    ("umwelt- und klimaschutz", "umwelt und klimaschutz"),
    ("Das ist 'ne Sache.", "Das ist ne Sache."), ("geht's", "geht's"),
    ("3 °", "Drei Grad"), ("5€", "Fünf Euro"), ("20°C", "Zwanzig Grad Celsius"),
]


@pytest.mark.parametrize("src,expected", DATES)
def test_dates(src, expected):
    assert normalize(src) == expected


@pytest.mark.parametrize("src,expected", TIMES)
def test_times(src, expected):
    assert normalize(src) == expected


@pytest.mark.parametrize("src,expected", MONEY)
def test_money(src, expected):
    assert normalize(src) == expected


@pytest.mark.parametrize("src,expected", UNITS)
def test_units(src, expected):
    assert normalize("Es sind " + src + " lang") == "Es sind " + expected + " lang"
    assert normalize(src)[:1].isupper() or src[:1] == "-"  # am Satzanfang groß


@pytest.mark.parametrize("src,expected", NUMBERS)
def test_numbers(src, expected):
    assert normalize(src) == expected


@pytest.mark.parametrize("src,expected", ABBREV)
def test_abbreviations(src, expected):
    assert normalize(src) == expected


@pytest.mark.parametrize("src,expected", SYMBOLS)
def test_symbols_and_punctuation(src, expected):
    assert normalize(src) == expected


ALLOWED = re.compile(r"^[^\W\d_]*(?:[ ,.;:!?'\-]|[^\W\d_])*$")


@pytest.mark.parametrize("src", [s for s, _ in DATES + TIMES + MONEY + UNITS + NUMBERS + ABBREV + SYMBOLS])
def test_output_is_clean(src):
    """Nur Buchstaben, Leerzeichen und die Interpunktion . , ; : ! ? - '; keine Ziffern, keine Doppelleerzeichen."""
    out = normalize(src)
    assert not re.search(r"\d", out)
    assert "  " not in out and out == out.strip()
    assert not re.search(r"[^\w\s,.;:!?'\-]", out), out


@pytest.mark.parametrize("src", [s for s, _ in DATES + TIMES + MONEY + UNITS + NUMBERS + ABBREV + SYMBOLS])
def test_idempotent(src):
    once = normalize(src)
    assert normalize(once) == once


def test_deterministic():
    txt = "Am 3. Mai 2020 um 14:30 Uhr kostete es 5,99 € (ca. 20 %)."
    assert len({normalize(txt) for _ in range(5)}) == 1


def test_empty_and_whitespace():
    assert normalize("") == ""
    assert normalize("   \n\t ") == ""
    assert normalize("...") == ""


def test_already_normalized_text_is_unchanged():
    s = "das ist ein ganz normaler satz, der nichts ändern soll."
    assert normalize(s) == s
    s2 = "Hast du das gesehen? Nein! Wirklich nicht."
    assert normalize(s2) == s2


def test_unicode_nfc():
    assert normalize("Müller") == "Müller"


def test_case_is_preserved():
    assert normalize("Der BMW fährt schnell.") == "Der BMW fährt schnell."


def test_sentence_start_capitalization_of_numbers():
    assert normalize("3 Äpfel.").startswith("Drei")
    assert normalize("Ich esse 3 Äpfel.").startswith("Ich esse drei")


def test_normalize_speed():
    text = ("Am 3. Mai 2020 um 14:30 Uhr kostete das 5,99 € (ca. 20 %), z. B. in Berlin. " * 4).strip()
    t = time.time()
    for _ in range(200):
        normalize(text)
    per = (time.time() - t) / 200
    assert per < 0.02, f"zu langsam: {per * 1000:.1f} ms pro Satz"
