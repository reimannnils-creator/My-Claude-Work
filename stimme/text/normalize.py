"""TTS-Frontend, Stufe 1: Text-Normalisierung.

``normalize(text)`` macht aus beliebigem deutschem Text reinen, vorlesbaren Text aus Wörtern und der Interpunktion
``. , ; : ! ? -`` (die Zeichen steuern später die Pausen). Zahlen, Datum, Uhrzeit, Währung, Einheiten, Abkürzungen,
Symbole, URLs/E-Mails werden ausgeschrieben; Unbekanntes (Emoji, fremde Schriften, Steuerzeichen) wird verworfen.
Die Groß-/Kleinschreibung bleibt erhalten (der G2P-Schritt nutzt sie z. B. für Akronyme).

Entscheidungen (begründet):

* Anführungszeichen werden **verworfen**: sie werden nicht gesprochen, und Pausen vor/nach wörtlicher Rede stehen
  bereits als ``:`` / ``,`` im Text.
* Klammern und Gedankenstriche werden zu **Komma-Pausen** (Einschub = kurze Pause + Intonationsneustart); Fußnoten-
  verweise wie ``[12]`` verschwinden ganz.
* Nebeneinanderstehende Satzzeichen werden zu **einem** Zeichen vereinigt (stärkstes gewinnt: ``. ? !`` vor ``: ;``
  vor ``,`` vor ``-``), damit das Akustikmodell keine unsinnigen Zeichenfolgen sieht.
* Zahlen ``1.000`` sind deutsche Tausenderpunkte; ``3.14`` (zwei Nachkommastellen) wird als Dezimalzahl gelesen.

Die kontextabhängigen Entscheidungen (Ordinalendung, ``ein``/``eins``, Jahr oder Menge) sind Heuristiken und in
``docs/TEXT_FRONTEND.md`` mit ihren Grenzen beschrieben.
"""
from __future__ import annotations

import re
import unicodedata
from functools import lru_cache
from pathlib import Path

from stimme.text import numbers as N

_DATA = Path(__file__).parent / "data"

# ----------------------------------------------------------------------------------------------------------------
# Tabellen
# ----------------------------------------------------------------------------------------------------------------
MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November",
          "Dezember"]
_MONTH_SET = set(MONTHS) | {"Jänner"}

# Buchstabennamen (gesprochen) – für Akronyme/Initialen im STT-Pfad; g2p hat die Phoneme dazu
LETTER_WORDS = {
    "a": "a", "b": "be", "c": "ze", "d": "de", "e": "e", "f": "ef", "g": "ge", "h": "ha", "i": "i", "j": "jot",
    "k": "ka", "l": "el", "m": "em", "n": "en", "o": "o", "p": "pe", "q": "ku", "r": "er", "s": "es", "t": "te",
    "u": "u", "v": "fau", "w": "we", "x": "ix", "y": "ypsilon", "z": "zet", "ä": "ä", "ö": "ö", "ü": "ü",
}

# Einheiten: Schlüssel -> (Singular, Plural, feminin?)
_U = {
    # Länge/Fläche/Volumen
    "km": ("Kilometer", "Kilometer", False), "m": ("Meter", "Meter", False), "dm": ("Dezimeter", "Dezimeter", False),
    "cm": ("Zentimeter", "Zentimeter", False), "mm": ("Millimeter", "Millimeter", False),
    "µm": ("Mikrometer", "Mikrometer", False), "μm": ("Mikrometer", "Mikrometer", False),
    "nm": ("Nanometer", "Nanometer", False),
    "km²": ("Quadratkilometer", "Quadratkilometer", False), "m²": ("Quadratmeter", "Quadratmeter", False),
    "cm²": ("Quadratzentimeter", "Quadratzentimeter", False), "mm²": ("Quadratmillimeter", "Quadratmillimeter", False),
    "qm": ("Quadratmeter", "Quadratmeter", False), "ha": ("Hektar", "Hektar", False),
    "km³": ("Kubikkilometer", "Kubikkilometer", False), "m³": ("Kubikmeter", "Kubikmeter", False),
    "cm³": ("Kubikzentimeter", "Kubikzentimeter", False), "mm³": ("Kubikmillimeter", "Kubikmillimeter", False),
    "cbm": ("Kubikmeter", "Kubikmeter", False),
    "l": ("Liter", "Liter", False), "ml": ("Milliliter", "Milliliter", False), "cl": ("Zentiliter", "Zentiliter", False),
    "dl": ("Deziliter", "Deziliter", False), "hl": ("Hektoliter", "Hektoliter", False),
    # Masse
    "kg": ("Kilogramm", "Kilogramm", False), "g": ("Gramm", "Gramm", False), "mg": ("Milligramm", "Milligramm", False),
    "µg": ("Mikrogramm", "Mikrogramm", False), "μg": ("Mikrogramm", "Mikrogramm", False),
    "t": ("Tonne", "Tonnen", True), "dt": ("Dezitonne", "Dezitonnen", True),
    # Zeit
    "s": ("Sekunde", "Sekunden", True), "sek": ("Sekunde", "Sekunden", True), "ms": ("Millisekunde", "Millisekunden", True),
    "µs": ("Mikrosekunde", "Mikrosekunden", True), "min": ("Minute", "Minuten", True),
    "h": ("Stunde", "Stunden", True), "Std": ("Stunde", "Stunden", True),
    # Geschwindigkeit
    "km/h": ("Kilometer pro Stunde", "Kilometer pro Stunde", False), "kmh": ("Kilometer pro Stunde", "Kilometer pro Stunde", False),
    "m/s": ("Meter pro Sekunde", "Meter pro Sekunde", False), "mph": ("Meile pro Stunde", "Meilen pro Stunde", True),
    "U/min": ("Umdrehung pro Minute", "Umdrehungen pro Minute", True), "l/min": ("Liter pro Minute", "Liter pro Minute", False),
    # Temperatur/Winkel
    "°C": ("Grad Celsius", "Grad Celsius", False), "°F": ("Grad Fahrenheit", "Grad Fahrenheit", False),
    "°": ("Grad", "Grad", False), "K": ("Kelvin", "Kelvin", False),
    # Energie/Leistung/Elektrik
    "W": ("Watt", "Watt", False), "kW": ("Kilowatt", "Kilowatt", False), "MW": ("Megawatt", "Megawatt", False),
    "GW": ("Gigawatt", "Gigawatt", False), "Wh": ("Wattstunde", "Wattstunden", True),
    "kWh": ("Kilowattstunde", "Kilowattstunden", True), "MWh": ("Megawattstunde", "Megawattstunden", True),
    "GWh": ("Gigawattstunde", "Gigawattstunden", True), "TWh": ("Terawattstunde", "Terawattstunden", True),
    "J": ("Joule", "Joule", False), "kJ": ("Kilojoule", "Kilojoule", False), "MJ": ("Megajoule", "Megajoule", False),
    "kcal": ("Kilokalorie", "Kilokalorien", True), "cal": ("Kalorie", "Kalorien", True),
    "PS": ("Pferdestärke", "Pferdestärken", True), "V": ("Volt", "Volt", False), "mV": ("Millivolt", "Millivolt", False),
    "kV": ("Kilovolt", "Kilovolt", False), "A": ("Ampere", "Ampere", False), "mA": ("Milliampere", "Milliampere", False),
    "mAh": ("Milliamperestunde", "Milliamperestunden", True), "Ah": ("Amperestunde", "Amperestunden", True),
    "Ω": ("Ohm", "Ohm", False),
    # Frequenz/Druck
    "Hz": ("Hertz", "Hertz", False), "kHz": ("Kilohertz", "Kilohertz", False), "MHz": ("Megahertz", "Megahertz", False),
    "GHz": ("Gigahertz", "Gigahertz", False),
    "Pa": ("Pascal", "Pascal", False), "hPa": ("Hektopascal", "Hektopascal", False), "kPa": ("Kilopascal", "Kilopascal", False),
    "MPa": ("Megapascal", "Megapascal", False), "bar": ("Bar", "Bar", False), "mbar": ("Millibar", "Millibar", False),
    "N": ("Newton", "Newton", False), "kN": ("Kilonewton", "Kilonewton", False),
    # Daten
    "Byte": ("Byte", "Byte", False), "Bit": ("Bit", "Bit", False), "bit": ("Bit", "Bit", False),
    "kB": ("Kilobyte", "Kilobyte", False), "KB": ("Kilobyte", "Kilobyte", False), "MB": ("Megabyte", "Megabyte", False),
    "GB": ("Gigabyte", "Gigabyte", False), "TB": ("Terabyte", "Terabyte", False), "PB": ("Petabyte", "Petabyte", False),
    "KiB": ("Kibibyte", "Kibibyte", False), "MiB": ("Mebibyte", "Mebibyte", False), "GiB": ("Gibibyte", "Gibibyte", False),
    "kbit": ("Kilobit", "Kilobit", False), "Mbit": ("Megabit", "Megabit", False), "Gbit": ("Gigabit", "Gigabit", False),
    "kbit/s": ("Kilobit pro Sekunde", "Kilobit pro Sekunde", False), "Mbit/s": ("Megabit pro Sekunde", "Megabit pro Sekunde", False),
    "Gbit/s": ("Gigabit pro Sekunde", "Gigabit pro Sekunde", False), "MB/s": ("Megabyte pro Sekunde", "Megabyte pro Sekunde", False),
    "GB/s": ("Gigabyte pro Sekunde", "Gigabyte pro Sekunde", False), "kB/s": ("Kilobyte pro Sekunde", "Kilobyte pro Sekunde", False),
    # Sonstiges
    "dB": ("Dezibel", "Dezibel", False), "mol": ("Mol", "Mol", False), "ppm": ("ppm", "ppm", False),
    "px": ("Pixel", "Pixel", False), "lm": ("Lumen", "Lumen", False), "lx": ("Lux", "Lux", False),
    "%": ("Prozent", "Prozent", False), "‰": ("Promille", "Promille", False),
    # Zahlwörter (Skalen)
    "Mio": ("Million", "Millionen", True), "Mio.": ("Million", "Millionen", True),
    "Mrd": ("Milliarde", "Milliarden", True), "Mrd.": ("Milliarde", "Milliarden", True),
    "Tsd": ("Tausend", "Tausend", False), "Tsd.": ("Tausend", "Tausend", False),
}
# Währungen: Schlüssel -> (Hauptwort, Unterwort, Unterwort-Plural?)
_CUR = {
    "€": "Euro", "EUR": "Euro", "Euro": "Euro", "$": "Dollar", "USD": "Dollar", "Dollar": "Dollar", "£": "Pfund",
    "GBP": "Pfund", "Pfund": "Pfund", "CHF": "Franken", "Franken": "Franken", "¥": "Yen", "JPY": "Yen", "Yen": "Yen",
}
_SUBUNIT = {"Euro": "Cent", "Dollar": "Cent", "Pfund": "Pence", "Franken": "Rappen"}
for _k in ("ct", "Cent", "cent"):
    _U[_k] = ("Cent", "Cent", False)
for _k, _v in _CUR.items():
    _U[_k] = (_v, _v, False)
_SCALE_KEYS = {"Mio", "Mio.", "Mrd", "Mrd.", "Tsd", "Tsd."}

_UNIT_ALT = "|".join(re.escape(k) for k in sorted(_U, key=len, reverse=True))
_UNIT_AFTER_RE = re.compile(rf"(?P<gap>[ ]?)(?P<unit>{_UNIT_ALT})")
_PER_AFTER_RE = re.compile(r"/(?P<u>[^\W\d_]+\.?)(?![^\W\d_])")
_CUR_BEFORE_RE = re.compile(r"(?P<cur>€|\$|£|¥|EUR|USD|CHF|GBP)[ ]?$")

# Kontextlisten für Ordinalendungen u. a.
_PREP_DAT = {"in", "mit", "aus", "von", "bei", "zu", "nach", "an", "auf", "vor", "unter", "über", "neben", "hinter",
             "zwischen", "seit", "außer", "gegenüber", "ab", "bis", "für", "gegen", "um", "durch", "ohne", "während",
             "wegen", "trotz", "innerhalb", "außerhalb", "beim", "zum", "zur", "vom", "am", "im", "ins", "ans", "aufs"}
_ORD_EN_DET = {"am", "im", "zum", "zur", "vom", "beim", "dem", "den", "des", "einem", "einen", "eines", "diesem",
               "diesen", "dieses", "jedem", "jeden", "jedes", "meinem", "meinen", "meines", "seinem", "seinen",
               "seines", "ihrem", "ihren", "ihres", "unserem", "unseren", "keinem", "keinen", "keines", "welchem",
               "welchen", "welches", "ins", "ans", "aufs", "manchem", "manchen"}
_ORD_E_DET = {"die", "das", "diese", "jene", "welche", "jede", "eine", "meine", "seine", "ihre", "unsere", "deine",
              "keine", "jenes", "welches", "dasselbe", "dieselbe"}
_ORD_ER_DET = {"ein", "kein", "mein", "sein", "dein", "unser", "euer"}
_ORD_DER_DET = {"der", "dieser", "jener", "jeder", "welcher", "solcher"}
_FEM_NOUNS = {"Klasse", "Runde", "Etage", "Reihe", "Stufe", "Welt", "Liga", "Generation", "Auflage", "Staffel",
              "Symphonie", "Sinfonie", "Woche", "Stunde", "Position", "Platzierung", "Spalte", "Zeile", "Seite",
              "Dekade", "Halbzeit", "Bundesliga", "Minute", "Sekunde", "Mannschaft", "Etappe", "Kategorie", "Gruppe",
              "Phase", "Version", "Edition", "Ausgabe", "Folge", "Szene", "Strophe", "Partei", "Instanz", "Kolonne",
              "Dimension", "Division", "Armee", "Flotte", "Fassung", "Stelle", "Chance", "Platzierung", "Schicht"}
_NEUT_NOUNS = {"Mal", "Jahrhundert", "Jahr", "Jahrtausend", "Semester", "Viertel", "Kind", "Quartal", "Drittel",
               "Reich", "Gebot", "Buch", "Haus", "Zimmer", "Stockwerk", "Obergeschoss", "Untergeschoss", "Spiel",
               "Album", "Tor", "Level", "Kapitel", "Amt", "Lebensjahr", "Schuljahr", "Studienjahr", "Halbjahr",
               "Rad", "Bataillon", "Regiment", "Korps"}
_ORD_NOUNS = (_FEM_NOUNS | _NEUT_NOUNS | _MONTH_SET |
              {"Platz", "Stock", "Weltkrieg", "Geburtstag", "Jahrestag", "Advent", "Sonntag", "Bezirk", "Satz",
               "Teil", "Band", "Akt", "Gang", "Rang", "Durchgang", "Lauf", "Versuch", "Spieltag", "Tag", "Monat",
               "Februar", "Kongress", "Senat", "Zug", "Mai", "Januar", "Dezember"})

_YEAR_PRE = {"jahr", "jahre", "jahres", "jahren", "seit", "bis", "ab", "von", "in", "im", "anfang", "ende", "mitte",
             "frühjahr", "frühling", "sommer", "herbst", "winter", "vor", "nach", "um", "zwischen", "ostern",
             "weihnachten", "jahrgang", "saison", "etwa", "gegen", "bereits", "erst", "schon", "noch"} | {m.lower() for m in _MONTH_SET}
_QTY_PRE = {"rund", "etwa", "circa", "knapp", "über", "fast", "mehr", "nur", "gut", "insgesamt", "genau", "ungefähr",
            "weniger", "beinahe", "bis", "zu", "als", "satte", "volle", "alle", "über"}
_REGNAL = {"Wilhelm", "Friedrich", "Karl", "Ludwig", "Heinrich", "Otto", "Johann", "Johannes", "Paul", "Pius", "Benedikt",
           "Franz", "Joseph", "Josef", "Georg", "Elisabeth", "Maria", "Katharina", "Peter", "Alexander", "Nikolaus", "Leopold",
           "Maximilian", "Ferdinand", "Rudolf", "Albrecht", "Konrad", "Philipp", "Gregor", "Clemens", "Leo", "Urban",
           "Innozenz", "Eduard", "Charles", "Louis", "Napoleon", "Victoria", "Viktoria", "Anna", "Sigismund", "Ernst",
           "August", "Stephan", "Boris", "Iwan", "Ivan", "Ramses", "Thutmosis", "Amenophis", "Karl", "Ludwig", "Kasimir"}
_ROMAN_CUES = {"Kapitel", "Teil", "Band", "Abschnitt", "Akt", "Artikel", "Anhang", "Typ", "Stufe", "Klasse", "Phase",
               "Gruppe", "Paragraph", "Weltkrieg", "Szene", "Buch", "Satz", "Staffel", "Folge", "Version", "Epoche",
               "Generation", "Kategorie", "Gen", "Faktor", "Sektion", "Block"}
_NONFEM_E_ENDINGS = ("ung", "heit", "keit", "schaft", "ion", "tät", "ik", "ur", "ei", "ie", "anz", "enz", "age", "in")
_NOT_ADJ = {"über", "aber", "oder", "unter", "etwas", "sonder", "weder", "jeder", "dieser", "welcher", "wieder", "immer",
            "hier", "der", "mehr", "sehr", "leider", "weiter", "außer", "unser", "euer", "mancher", "jener", "solcher"}

# ----------------------------------------------------------------------------------------------------------------
# Zeichenbereinigung
# ----------------------------------------------------------------------------------------------------------------
_TRANS: dict[int, str | None] = {}
for _c in "               　\t\r\x0b\x0c\x85  ":
    _TRANS[ord(_c)] = " "
for _c in "​‌‍⁠﻿­‎‏‪‫‬‭‮":
    _TRANS[ord(_c)] = None
for _c in "„“”\"«»‚‘‹›❝❞〝〞‟❛❜":
    _TRANS[ord(_c)] = None
for _c in "’ʼ´`′ʹ":
    _TRANS[ord(_c)] = "'"
for _c in "—―‒":
    _TRANS[ord(_c)] = "–"
_TRANS[ord("−")] = "-"
_TRANS[ord("‑")] = "-"
_TRANS[ord("…")] = "..."
_TRANS[ord("×")] = "×"
for _c, _n in {"α": "Alpha", "β": "Beta", "γ": "Gamma", "δ": "Delta", "ε": "Epsilon", "λ": "Lambda", "π": "Pi",
               "σ": "Sigma", "Σ": "Sigma", "Ω": "Omega", "ω": "Omega", "Δ": "Delta", "θ": "Theta", "φ": "Phi"}.items():
    _TRANS[ord(_c)] = " " + _n + " "
for _c in "µμ":
    _TRANS[ord(_c)] = "µ"
for _i in range(0, 32):
    if _i not in (9, 10, 13) and _i not in (1, 2, 3):
        _TRANS[_i] = " "
_TRANS[0x7F] = " "

_BULLET_LINE_RE = re.compile(r"(?m)^[ ]*(?:[•●▪■◦‣▸►*]|[-–](?=[ ]))[ ]+")
_NUM_LIST_RE = re.compile(r"(?m)^[ ]*\d{1,2}[)][ ]+")
_THIN_THOUSANDS_RE = re.compile(r"(?<=\d)[   ](?=\d{3}(?!\d))")
_SPECIAL_RE = re.compile(r"[&+=@#§%°²³/\\|*<>~©®™†‰$€£¥…()\[\]{}\n^·•×÷±≈≤≥∞µμΩ_−–]|\.{2,}")
_HAS_DIGIT_RE = re.compile(r"\d")


# ----------------------------------------------------------------------------------------------------------------
# Hilfsfunktionen für Kontext
# ----------------------------------------------------------------------------------------------------------------
_WORD_RE = re.compile(r"[^\W\d_]+")
_SENT_BREAK_RE = re.compile(r"(?<!\d)[.!?]\s|[!?;:]\s|\n")


def _words_before(s: str, pos: int, k: int = 3) -> list[str]:
    """Die letzten ``k`` Wörter (Originalschreibung) vor ``pos`` im selben Satz."""
    window = s[max(0, pos - 80):pos]
    last = None
    for m in _SENT_BREAK_RE.finditer(window):
        last = m
    if last is not None:
        window = window[last.end():]
    return _WORD_RE.findall(window)[-k:]


def _next_word(s: str, pos: int) -> str | None:
    m = re.match(r"[ ]*([^\W\d_]+)", s[pos:pos + 60])
    return m.group(1) if m else None


def _is_sentence_start(s: str, pos: int) -> bool:
    j = pos - 1
    while j >= 0 and s[j] == " ":
        j -= 1
    if j < 0:
        return True
    ch = s[j]
    if ch in ".!?\n":
        # Ordnungspunkt hinter einer Ziffer ist kein Satzende
        return not (ch == "." and j > 0 and s[j - 1].isdigit())
    return False


def _cap(text: str, s: str, pos: int) -> str:
    return N.capitalize_first(text) if _is_sentence_start(s, pos) else text


# ----------------------------------------------------------------------------------------------------------------
# Abkürzungen
# ----------------------------------------------------------------------------------------------------------------
@lru_cache(maxsize=1)
def _load_abbreviations() -> tuple[dict[str, tuple[str, str]], int]:
    table: dict[str, tuple[str, str]] = {}
    maxparts = 1
    path = _DATA / "abbreviations_de.tsv"
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        cols = line.split("\t")
        if len(cols) < 2:
            continue
        key = re.sub(r"\s+", "", cols[0])
        flags = cols[2].strip() if len(cols) > 2 else ""
        table[key] = (cols[1].strip(), flags)
        maxparts = max(maxparts, key.count("."))
    return table, maxparts


_AMBIGUOUS_LC = {"max.", "min."}
_ABBR_CAND_RE = re.compile(r"(?<![^\W_])(?:[^\W\d_]{1,6}\.[ ]?){1,4}")
_PART_RE = re.compile(r"[^\W\d_]+\.")
_STR_SUFFIX_RE = re.compile(r"(?<=[^\W\d_])str\.(?![^\W\d_])")
_INITIAL_RE = re.compile(r"(?<![^\W_])([A-ZÄÖÜ])\.[ ](?=[A-ZÄÖÜ][a-zäöüß]|[A-ZÄÖÜ]\.)")
_DIPL_RE = re.compile(r"Dipl\.-([A-ZÄÖÜ][a-zäöüß]+)\.?")


def _abbr_callback(m: re.Match) -> str:
    table, maxparts = _load_abbreviations()
    s = m.string
    group = m.group()
    parts = _PART_RE.findall(group)
    spaced = group.endswith(" ")
    out: list[str] = []
    i = 0
    cursor = 0  # Position in group
    # Teil-Positionen bestimmen
    spans = [(pm.start(), pm.end()) for pm in _PART_RE.finditer(group)]
    consumed_to = 0
    while i < len(parts):
        matched = False
        for j in range(min(len(parts), i + maxparts + 1), i, -1):
            key = "".join(parts[i:j])
            ent = table.get(key)
            if ent is None:
                continue
            exp, flags = ent
            end_abs = m.start() + spans[j - 1][1]
            rest = s[end_abs:end_abs + 40]
            nxt = re.match(r"[ ]*(\S)", rest)
            nxt_ch = nxt.group(1) if nxt else ""
            if "C" in flags and not (nxt_ch[:1].isupper()):
                continue
            if key in _AMBIGUOUS_LC and not (nxt_ch[:1].islower() or nxt_ch[:1].isdigit()):
                continue  # "max." am Satzende ist ein Name, "max. 5" eine Abkürzung
            if "N" in flags and not (nxt_ch[:1].isdigit()):
                continue
            before = s[max(0, m.start() + spans[i][0] - 3):m.start() + spans[i][0]]
            if "D" in flags and re.search(r"\d[ ]?$", before):
                continue  # "3 Mio." läuft über die Einheitenlogik
            if "P" in flags and not re.search(r"\d[ ]?$", before):
                continue
            # Text vor dem Treffer (nicht verarbeiteter Teil des Kandidaten unverändert lassen)
            out.append(group[consumed_to:spans[i][0]])
            tail = exp
            if "E" in flags:
                at_end = nxt_ch == "" or nxt_ch.isupper()
                # Satzende nur, wenn danach ein Großbuchstabe/Textende folgt und kein Folgewort klein beginnt
                if at_end:
                    tail = exp + "."
            elif "e" in flags and nxt_ch == "":
                tail = exp + "."
            out.append(tail)
            consumed_to = spans[j - 1][1]
            i = j
            matched = True
            break
        if not matched:
            i += 1
    out.append(group[consumed_to:])
    res = "".join(out)
    # Leerzeichen nach der Abkürzung bewahren
    if spaced and not res.endswith(" "):
        res += " "
    return res


def _expand_abbreviations(s: str) -> str:
    s = _DIPL_RE.sub(lambda m: "Diplom-" + {"Ing": "Ingenieur", "Inf": "Informatiker", "Kfm": "Kaufmann"}.get(m.group(1), m.group(1)), s)
    s = _STR_SUFFIX_RE.sub("straße", s)
    s = _ABBR_CAND_RE.sub(_abbr_callback, s)
    s = _INITIAL_RE.sub(lambda m: m.group(1) + " ", s)
    return s


# ----------------------------------------------------------------------------------------------------------------
# URL / E-Mail
# ----------------------------------------------------------------------------------------------------------------
_EMAIL_RE = re.compile(r"(?<![\w.@-])[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
_URL_RE = re.compile(
    r"(?i)(?<![\w@.-])(?:(?:https?|ftp)://[^\s<>\"']+|www\.[^\s<>\"']+|"
    r"[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:de|com|org|net|eu|at|ch|info|io|edu|gov|tv|app|dev)(?![a-z0-9])(?:/[^\s<>\"']*)?)")
_WEB_SYM = {".": "Punkt", "@": "at", "/": "Schrägstrich", "-": "Bindestrich", "_": "Unterstrich", ":": "Doppelpunkt",
            "?": "Fragezeichen", "=": "gleich", "&": "und", "#": "Raute", "~": "Tilde", "+": "plus", "%": "Prozent"}


def _spell_web(tok: str) -> str:
    tok = re.sub(r"(?i)^(?:https?|ftp)://", "", tok)
    parts: list[str] = []
    for m in re.finditer(r"[^\W\d_]+|\d+|.", tok):
        t = m.group()
        if t.isdigit():
            parts.append(N.digits(t) if len(t) > 3 or t.startswith("0") else N.cardinal(int(t)))
        elif t[0].isalpha():
            parts.append(t)
        else:
            parts.append(_WEB_SYM.get(t, ""))
    return " ".join(p for p in parts if p)


def _web_callback(m: re.Match) -> str:
    tok = m.group()
    trail = ""
    while tok and tok[-1] in ".,;:!?)]}'":
        trail = tok[-1] + trail
        tok = tok[:-1]
    return " " + _spell_web(tok) + " " + trail


# ----------------------------------------------------------------------------------------------------------------
# Datum, Uhrzeit, Verhältnis
# ----------------------------------------------------------------------------------------------------------------
_DATE_FULL_RE = re.compile(r"(?<![\d.,])(\d{1,2})\.[ ]?(\d{1,2})\.[ ]?(\d{4}|\d{2})(?![\d])")
_DATE_NOYEAR_RE = re.compile(r"(?<![\d.,])(\d{1,2})\.(\d{1,2})\.(?![\d])")
_DATE_ISO_RE = re.compile(r"(?<![\d.,-])(\d{4})-(\d{2})-(\d{2})(?![\d])")
_MONTH_YEAR_RE = re.compile(r"(?<![\d.,])(\d{1,2})/(\d{4})(?![\d/])")


def _year2(y: str) -> int:
    v = int(y)
    if len(y) == 4:
        return v
    return 2000 + v if v <= 39 else 1900 + v


def _date_ending(s: str, start: int, month_masc: bool = True) -> str:
    ws = [w.lower() for w in _words_before(s, start, 3)]
    return _ordinal_ending(ws, "Mai")


def _date_words(d: int, mth: int, y: int | None, s: str, start: int) -> str | None:
    if not (1 <= d <= 31 and 1 <= mth <= 12):
        return None
    end = _date_ending(s, start)
    txt = N.ordinal(d, end) + " " + MONTHS[mth - 1]
    if y is not None:
        txt += " " + N.year(y) if 1100 <= y <= 1999 else " " + N.cardinal(y)
    return _cap(txt, s, start)


def _date_full_cb(m: re.Match) -> str:
    r = _date_words(int(m.group(1)), int(m.group(2)), _year2(m.group(3)), m.string, m.start())
    return r if r is not None else m.group()


def _date_noyear_cb(m: re.Match) -> str:
    r = _date_words(int(m.group(1)), int(m.group(2)), None, m.string, m.start())
    return r if r is not None else m.group()


def _date_iso_cb(m: re.Match) -> str:
    r = _date_words(int(m.group(3)), int(m.group(2)), int(m.group(1)), m.string, m.start())
    return r if r is not None else m.group()


_TIME_UHR_RE = re.compile(r"(?<![\d.,:])(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?[ ]?Uhr\b")
_TIME_RE = re.compile(r"(?<![\d.,:])(\d{1,2}):([0-5]\d)(?::([0-5]\d))?(?![\d:])(?:[ ]?Uhr\b|[ ]?(?:h\b|Std\b\.?))?")
_RATIO_RE = re.compile(r"(?<![\d.,:])(\d{1,3}):(\d{1,3})(?![\d:])")


def _time_words(h: int, mi: int, sec: int | None) -> str | None:
    if h > 24 or mi > 59 or (sec is not None and sec > 59):
        return None
    out = N.cardinal(h, "ein") + " Uhr"
    if mi:
        out += " " + N.cardinal(mi)
    if sec:
        out += " und " + N.cardinal(sec, "eine") + (" Sekunde" if sec == 1 else " Sekunden")
    return out


def _time_cb(m: re.Match) -> str:
    h, mi = int(m.group(1)), int(m.group(2))
    sec = int(m.group(3)) if m.group(3) else None
    tail = m.group().rstrip()
    has_uhr = tail.endswith("Uhr")
    if tail.endswith(("h", "Std", "Std.")) and not has_uhr:
        # Dauer: "1:30 h" -> "eine Stunde dreißig Minuten"
        res = N.cardinal(h, "eine") + (" Stunde" if h == 1 else " Stunden")
        if mi:
            res += " " + N.cardinal(mi, "eine") + (" Minute" if mi == 1 else " Minuten")
        if sec:
            res += " " + N.cardinal(sec, "eine") + (" Sekunde" if sec == 1 else " Sekunden")
        return _cap(res, m.string, m.start())
    if not has_uhr and h > 24:
        return m.group()
    # Ohne "Uhr": nur zweistellige Minuten und Stunde <= 24, sonst Spielstand/Verhältnis
    r = _time_words(h, mi, sec)
    if r is None:
        return m.group()
    return _cap(r, m.string, m.start())


def _ratio_cb(m: re.Match) -> str:
    return _cap(N.cardinal(int(m.group(1))) + " zu " + N.cardinal(int(m.group(2))), m.string, m.start())


# ----------------------------------------------------------------------------------------------------------------
# Ordinalendungen
# ----------------------------------------------------------------------------------------------------------------
def _ordinal_ending(prev: list[str], nxt: str | None) -> str:
    """Endung der Ordnungszahl aus dem Kontext (Wörter davor in Kleinschreibung, Folgewort in Originalschreibung)."""
    p1 = prev[-1] if prev else ""
    p2 = prev[-2] if len(prev) > 1 else ""
    p3 = prev[-3] if len(prev) > 2 else ""
    fem_next = nxt in _FEM_NOUNS if nxt else False
    neut_next = nxt in _NEUT_NOUNS if nxt else False
    if p1 in _ORD_EN_DET:
        return "en"
    if p1 in _ORD_DER_DET:
        if p2 in _PREP_DAT or fem_next:
            return "en"
        return "e"
    if p1 in _ORD_E_DET:
        return "e"
    if p1 in _ORD_ER_DET:
        return "es" if neut_next else ("e" if fem_next else "er")
    if p1 in ("bis", "und", "oder"):
        # "vom 1. bis 3. Mai", "am 3. und 4. Mai"
        if p2 in _ORD_EN_DET or p3 in _ORD_EN_DET or p2 in _PREP_DAT or p1 == "bis":
            return "en"
        if p2 in _ORD_E_DET or p2 in _ORD_DER_DET:
            return "en" if p1 == "und" and p2 in ("den", "die") else "e"
    if p1 in _PREP_DAT:
        return "en"
    # ohne Artikel/Präposition: nach dem Folgewort entscheiden (starke Deklination Nominativ)
    if fem_next:
        return "e"
    if neut_next:
        return "es"
    return "er"


# ----------------------------------------------------------------------------------------------------------------
# Zahlen (Hauptschleife)
# ----------------------------------------------------------------------------------------------------------------
_NUM_RE = re.compile(
    r"(?<![\w.,/'])(?P<sign>[-+](?=\d))?(?P<num>\d{1,3}(?:\.\d{3})+(?!\d)|\d+)(?:,(?P<frac>\d+)(?!\d))?")
_EN_DEC_RE = re.compile(r"(?<![\w.,])(\d+)\.(\d{1,2}|\d{4,})(?![\d.]|\.\d)")
_VERSION_RE = re.compile(r"(?<![\w.,])(\d+)\.(\d+)\.(\d+)(?![\d])")
_RANGE_RE = re.compile(r"(?<![\w.,/:])(\d+(?:,\d+)?)([ ]?[-–][ ]?)(\d+(?:,\d+)?)(?!\d|,\d|:|/|\.\d)")
_FRAC_RE = re.compile(r"(?<![\w.,/])(?:(\d+)[ ])?(\d{1,3})/(\d{1,4})(?![\w/]|\.\d)")
_UNI_FRAC_RE = re.compile("(?:(\\d+)[ ]?)?([" + "".join(N.UNICODE_FRACTIONS) + "])")
_DECADE_RE = re.compile(r"(?<![\w.,])(\d{2}|\d{4})er(?![^\W\d_]{2})(?:-(?=[A-ZÄÖÜ]))?")
_NUM_HYPH_RE = re.compile(r"(?<![\w.,])(\d+)-(?=[^\W\d_])")
_TIMES_RE = re.compile(r"(?<![\w.,])(\d+)[x×](?![^\W\d_]|\d)")
_MULT_RE = re.compile(r"(?<=\d)[ ]?[×·*x][ ]?(?=\d)")
_LETTERDIGIT_RE = re.compile(r"(?<![\w])([A-Za-zÄÖÜäöü]{1,5})(\d{1,4})(?![\w])")
_LETTERDIGITLETTER_RE = re.compile(r"(?<![\w])([A-Z])(\d)([A-Z])(?![\w])")
_PHONE_REST_RE = re.compile(r"(?:[ /\-–]\d+)+")
_REGNAL_RE = re.compile(r"(?<![\w])([A-ZÄÖÜ][a-zäöüß]+)[ ]([IVX]{1,5})(\.?)(?![\w])")
_ROMAN_CUE_RE = re.compile(r"(?<![\w])(" + "|".join(sorted(_ROMAN_CUES)) + r")[ ]([IVXLC]{1,6})(?![\w])")
_ROMAN_ORD_RE = re.compile(r"(?<![\w])([IVXLC]{1,6})\.[ ](?=(?:Weltkrieg|Jahrhundert|Jahrtausend|Reich|Republik|Klasse|Liga|Symphonie|Sinfonie|Platz|Dynastie|Legislaturperiode|Kreuzzug|Bundesliga|Internationale))")
_MINUS_RE = re.compile(r"(?<=\d)[ ]-[ ](?=\d)")
_PLUS_RE = re.compile(r"(?<=\d)[ ]?\+[ ]?(?=\d)")
_EQ_RE = re.compile(r"[ ]?=[ ]?")


_FEM_ONE = {"Frau", "Woche", "Stunde", "Minute", "Sekunde", "Million", "Milliarde", "Mark", "Sache", "Katze", "Person",
            "Zeit", "Hand", "Nacht", "Stadt", "Welt", "Frage", "Reise", "Nummer", "Zahl", "Uhr", "Maus", "Kuh", "Mutter",
            "Tochter", "Schwester", "Mannschaft", "Gruppe", "Familie", "Firma", "Antwort", "Bank", "Wand", "Kraft"}
_FEM_ONE_END = ("ung", "heit", "keit", "schaft", "ion", "tät", "ik", "ur", "anz", "enz", "age", "ei", "ie", "e")
_NOT_YEAR_PRE = {"seite", "nummer", "nr", "platz", "gleis", "zimmer", "raum", "paragraf", "kapitel", "artikel", "band",
                 "buch", "haus", "straße", "kilometer", "linie", "bus", "zug", "gate", "block", "halle", "etage",
                 "stock", "größe", "gr", "preis", "betrag", "summe", "gesamt", "insgesamt", "kosten", "zahl"}


def _one_form(nxt: str | None, prev: list[str]) -> str:
    """Form von „1“ vor dem Folgewort: ein / eine / eins."""
    if not nxt:
        return "eins"
    if nxt == "Uhr":
        return "ein"
    if nxt[0].isupper():
        if nxt in _FEM_ONE:
            return "eine"
        low = nxt.lower()
        if low.endswith(_FEM_ONE_END) and not low.endswith(("ge", "ke", "re")) or low.endswith(("ung", "heit", "keit")):
            return "eine"
        return "ein"
    low = nxt.lower()
    if len(low) >= 5 and low.endswith(("es", "er")) and low not in _NOT_ADJ:
        return "ein"
    return "eins"


def _decide_year(val: int, nxt: str | None, prev_l: list[str], prev_w: list[str] | None = None) -> bool:
    """Jahreszahl (True) oder Menge (False) für 4-stellige Zahlen 1100–2099 ohne Tausenderpunkt."""
    if not 1100 <= val <= 2099:
        return False
    if prev_w and len(prev_w[-1]) >= 2 and prev_w[-1].isupper():
        return False  # "ICE 1234", "Typ A 1500"
    p1 = prev_l[-1] if prev_l else ""
    if nxt and (nxt in _U or nxt in _CUR or nxt.lower() in ("prozent", "euro", "cent", "dollar", "meter", "kilometer", "mal",
                                                            "grad", "stück", "personen", "menschen", "mark")):
        return False
    if p1 in _NOT_YEAR_PRE:
        return False
    if p1 in _QTY_PRE and p1 not in ("bis", "zu") or (len(prev_l) > 1 and prev_l[-2] == "mehr" and p1 == "als"):
        return False
    if p1 in _YEAR_PRE:
        return True
    if nxt is None:
        return True
    return nxt[0].islower()


def _match_unit(s: str, end: int):
    """Einheit direkt hinter einer Zahl (mit höchstens einem Leerzeichen). Gibt (Schlüssel, Match) oder (None, None)."""
    um = _UNIT_AFTER_RE.match(s, end, min(len(s), end + 48))
    if um is None:
        return None, None
    key = um.group("unit")
    gap = um.group("gap")
    if len(key) == 1 and key.isalpha() and key.isupper() and gap and key not in ("V", "W"):
        return None, None  # "5 A", "3 N": zu mehrdeutig, nur ohne Leerzeichen
    if key in ("K",) and gap:
        return None, None
    nxt = s[um.end():um.end() + 1]
    if key[-1].isalpha() and nxt and (nxt.isalpha() or nxt in "²³" or nxt.isdigit()):
        return None, None
    if key[-1].isalpha() and nxt == "/" and not _PER_AFTER_RE.match(s, um.end()):
        return None, None
    return key, um


def _money_words(whole: int, cents: int | None, cur: str) -> str:
    name = _CUR.get(cur, cur)
    if not cents:
        return N.cardinal(whole, "ein") + " " + name
    if whole == 0:
        return N.cardinal(cents, "ein") + " " + _SUBUNIT.get(name, "Cent")
    return N.cardinal(whole, "ein") + " " + name + " " + N.cardinal(cents, "eins")


def _convert_money(digits_only: str, frac: str | None, cur: str, tail_dash: bool) -> str:
    whole = int(digits_only)
    name = _CUR[cur]
    if frac is not None and len(frac) > 2:
        return N.decimal(digits_only, frac) + " " + name
    cents = None
    if frac is not None:
        cents = int(frac) * (10 if len(frac) == 1 else 1)
    return _money_words(whole, None if tail_dash else cents, cur)


def _process_numbers(s: str) -> str:
    out: list[str] = []
    last = 0
    consumed = 0
    for m in _NUM_RE.finditer(s):
        start, end = m.span()
        if start < consumed:
            continue
        sign = m.group("sign")
        num = m.group("num")
        frac = m.group("frac")
        digits_only = num.replace(".", "")
        sign_word = "" if not sign else ("minus " if sign == "-" else "plus ")
        prev_words = _words_before(s, start, 3)
        prev_l = [w.lower() for w in prev_words]
        pre_start = start
        cur_before = None
        if not sign:
            cm = _CUR_BEFORE_RE.search(s, max(last, start - 6), start)
            if cm:
                cur_before = cm.group("cur")
                pre_start = cm.start()
        out.append(s[last:pre_start])
        unit_key, um = _match_unit(s, end)
        new_end = end
        repl: str
        tail_dash = re.match(r",[-–]", s[end:end + 3]) if frac is None else None
        if cur_before is not None or (unit_key in _CUR) or (tail_dash and unit_key is None
                                                           and _match_unit(s, end + 2)[0] in _CUR):
            cur = cur_before
            if unit_key in _CUR:
                cur = cur or unit_key
                new_end = um.end()
            elif tail_dash:
                k2, um2 = _match_unit(s, end + 2)
                if k2 in _CUR:
                    cur = cur or k2
                    new_end = um2.end()
            elif cur_before is not None and unit_key in _SCALE_KEYS:
                # "€ 3 Mio." -> "drei Millionen Euro"
                cnt = N.decimal(digits_only, frac) if frac is not None else N.cardinal(int(digits_only), "eine")
                phrase = _unit_phrase(cnt, frac is None and int(digits_only) == 1, unit_key) + " " + _CUR[cur_before]
                out.append(_cap(sign_word + phrase, s, pre_start))
                last = consumed = um.end()
                continue
            if tail_dash and unit_key in _CUR:
                new_end = max(new_end, end + 2)
            repl = sign_word + _convert_money(digits_only, frac, cur, bool(tail_dash))
        elif unit_key is not None:
            is_one = False
            if frac is not None:
                count = N.decimal(digits_only, frac)
            else:
                val = int(digits_only)
                is_one = val == 1
                count = N.cardinal(val, "eine" if _U[unit_key][2] else "ein")
            new_end = um.end()
            phrase = _unit_phrase(sign_word + count, is_one and not sign_word, unit_key)
            if unit_key in _SCALE_KEYS:
                k2, um2 = _match_unit(s, new_end)
                if k2 in _CUR:
                    phrase += " " + _CUR[k2]
                    new_end = um2.end()
            repl = phrase
        else:
            r = _bare_number(s, start, end, sign_word, num, digits_only, frac, prev_words, prev_l)
            repl, new_end = r
        if unit_key is not None or cur_before is not None:
            pm = _PER_AFTER_RE.match(s, new_end)
            if pm:
                u = pm.group("u")
                word = _U[u][0] if u in _U else u
                repl += " pro " + word
                new_end = pm.end()
        out.append(_cap(repl, s, pre_start) if repl[:1].islower() else repl)
        last = consumed = new_end
    out.append(s[last:])
    return "".join(out)


def _unit_phrase(count_words: str, is_one: bool, key: str) -> str:
    sing, plur, _fem = _U[key]
    return count_words + " " + (sing if is_one else plur)


def _is_ordinal_context(prev_l: list[str], nw: str | None, after: str) -> bool:
    if nw is not None:
        if nw in _ORD_NOUNS or nw in _MONTH_SET:
            return True
        if prev_l and (prev_l[-1] in _ORD_EN_DET or prev_l[-1] in _ORD_E_DET or prev_l[-1] in _ORD_ER_DET
                       or prev_l[-1] in _ORD_DER_DET or prev_l[-1] in _PREP_DAT
                       or prev_l[-1] in ("bis", "und", "oder", "erst")):
            return nw[0].isupper() or nw.lower() in ("und", "bis", "oder", "mal", "von")
        return False
    if re.match(r"[ ]+\d", after) or after.strip() == "" or after.lstrip()[:1] in ",;:!?":
        return bool(prev_l) and (prev_l[-1] in _ORD_EN_DET or prev_l[-1] in _PREP_DAT)
    return False


def _bare_number(s, start, end, sign_word, num, digits_only, frac, prev_words, prev_l):
    nxt = _next_word(s, end)
    rest = s[end:end + 60]
    # Telefon/Kennziffern: führende Null (>= 3 Stellen), +Ländercode, sehr lange Ziffernfolgen, PLZ
    if frac is None and (
            (digits_only.startswith("0") and len(digits_only) >= 3 and "." not in num)
            or (sign_word == "plus " and 1 <= len(digits_only) <= 3 and _PHONE_REST_RE.match(rest))
            or len(digits_only) >= 10
            or (prev_l and prev_l[-1] in ("plz", "postleitzahl") and len(digits_only) == 5)):
        if sign_word == "plus " and len(digits_only) <= 3:
            head = "plus " + N.cardinal(int(digits_only))
        else:
            head = sign_word + N.digits(digits_only)
        new_end = end
        groups = [head]
        pm = _PHONE_REST_RE.match(rest)
        if pm and (digits_only.startswith("0") or sign_word == "plus "):
            for g in re.findall(r"\d+", pm.group()):
                groups.append(N.digits(g))
            new_end = end + pm.end()
        return (", ".join(groups) if len(groups) > 1 else groups[0]), new_end
    if frac is not None:
        return sign_word + N.decimal(digits_only, frac), end
    val = int(digits_only)
    # Ordnungszahl
    if rest.startswith(".") and "." not in num and len(digits_only) <= 3 and val > 0 and not sign_word:
        after = rest[1:]
        wm = re.match(r"[ ]+([^\W\d_]+)", after)
        nw = wm.group(1) if wm else None
        if _is_ordinal_context(prev_l, nw, after):
            return N.ordinal(val, _ordinal_ending(prev_l, nw)), end + 1
    if "." not in num and not sign_word and _decide_year(val, nxt, prev_l, prev_words):
        return N.year(val), end
    one = _one_form(nxt, prev_l) if val % 10 == 1 and val % 100 != 11 else "eins"
    return sign_word + N.cardinal(val, one), end


# ----------------------------------------------------------------------------------------------------------------
# Vorstufen für Zahlen
# ----------------------------------------------------------------------------------------------------------------
def _range_cb(m: re.Match) -> str:
    a, sep, b = m.group(1), m.group(2), m.group(3)
    try:
        fa = float(a.replace(",", "."))
        fb = float(b.replace(",", "."))
    except ValueError:
        return m.group()
    if fa < fb:
        return f"{a} bis {b}"
    if " " in sep:
        return f"{a} minus {b}" if fa > fb else m.group()
    if fa == fb or (len(a) <= 2 and len(b) <= 2):
        return f"{a} zu {b}"
    return m.group()


_NEUT_UNITS = {"Kilo", "Pfund", "Jahr", "Glas", "Brot", "Stück", "Dutzend", "Gramm", "Kilogramm", "Prozent", "Mal"} | _NEUT_NOUNS


def _halb_form(m: re.Match, end: int) -> str:
    nxt = _next_word(m.string, end)
    if nxt and nxt[0].isupper():
        if nxt in _FEM_ONE or nxt.lower().endswith(("e", "ung", "heit", "keit", "schaft", "ion")) and nxt not in _NEUT_UNITS:
            return "eine halbe"
        if nxt in _NEUT_UNITS:
            return "ein halbes"
        return "ein halber"
    return "ein halb"


def _frac_cb(m: re.Match) -> str:
    whole, num, den = m.group(1), int(m.group(2)), int(m.group(3))
    if den in (2, 3, 4, 5, 6, 8, 10, 100, 1000) and 0 < num < den:
        if whole:
            if num == 1 and den == 2:
                return _cap(N.cardinal(int(whole), "ein") + "einhalb", m.string, m.start())
            return _cap(N.cardinal(int(whole)) + " und " + N.fraction(num, den), m.string, m.start())
        if num == 1 and den == 2:
            return _cap(_halb_form(m, m.end()), m.string, m.start())
        return _cap(N.fraction(num, den), m.string, m.start())
    return m.group()


def _unifrac_cb(m: re.Match) -> str:
    whole = m.group(1)
    num, den = N.UNICODE_FRACTIONS[m.group(2)]
    if whole:
        if (num, den) == (1, 2):
            return _cap(N.cardinal(int(whole), "ein") + "einhalb", m.string, m.start())
        return _cap(N.cardinal(int(whole)) + " und " + N.fraction(num, den), m.string, m.start())
    if (num, den) == (1, 2):
        return _cap(_halb_form(m, m.end()), m.string, m.start())
    return _cap(N.fraction(num, den), m.string, m.start())


def _decade_cb(m: re.Match) -> str:
    n = int(m.group(1))
    w = N.year(n) if len(m.group(1)) == 4 else N.cardinal(n)
    sep = " " if m.group().endswith("-") else ""
    return _cap(w + "er" + sep, m.string, m.start())


def _numhyph_cb(m: re.Match) -> str:
    # "3-jährig" -> "dreijährig" (Suffix klein), "5-Euro-Schein" -> "fünf-Euro-Schein"
    n = int(m.group(1))
    nxt = m.string[m.end():m.end() + 1]
    w = _cap(N.cardinal(n, "ein"), m.string, m.start())
    if nxt.islower():
        return w
    return w + "-"


def _times_cb(m: re.Match) -> str:
    n = int(m.group(1))
    return _cap(N.cardinal(n, "ein") + "mal" if n != 1 else "einmal", m.string, m.start())


def _letterdigit_cb(m: re.Match) -> str:
    letters, dig = m.group(1), m.group(2)
    if not (letters.isupper() or len(letters) == 1):
        return m.group()
    n = dig if dig.startswith("0") and len(dig) > 1 else None
    return letters + " " + (N.digits(dig) if n else N.cardinal(int(dig)))


def _ldl_cb(m: re.Match) -> str:
    return m.group(1) + " " + N.cardinal(int(m.group(2))) + " " + m.group(3)


def _version_cb(m: re.Match) -> str:
    a, b, c = m.groups()
    if len(b) == 3 and len(c) == 3 and len(a) <= 3:
        return m.group()  # 1.234.567: Tausenderpunkte
    return _cap(" Punkt ".join(N.cardinal(int(g)) for g in m.groups()), m.string, m.start())


def _endec_cb(m: re.Match) -> str:
    return _cap(N.decimal(m.group(1), m.group(2)), m.string, m.start())


def _regnal_cb(m: re.Match) -> str:
    name, rom, dot = m.group(1), m.group(2), m.group(3)
    if name not in _REGNAL:
        return m.group()
    v = N.roman_to_int(rom)
    if v is None or v > 39:
        return m.group()
    res = name + " der " + N.capitalize_first(N.ordinal(v, "e"))
    if dot:
        rest = m.string[m.end():m.end() + 4].lstrip(" ")
        if rest == "" or rest[0].isupper():
            res += "."
    return res


def _roman_cue_cb(m: re.Match) -> str:
    v = N.roman_to_int(m.group(2))
    if v is None:
        return m.group()
    return m.group(1) + " " + N.cardinal(v)


def _roman_ord_cb(m: re.Match) -> str:
    v = N.roman_to_int(m.group(1))
    if v is None:
        return m.group()
    ws = [w.lower() for w in _words_before(m.string, m.start(), 3)]
    nxt = _next_word(m.string, m.end())
    return N.ordinal(v, _ordinal_ending(ws, nxt)) + " "


# ----------------------------------------------------------------------------------------------------------------
# Symbole
# ----------------------------------------------------------------------------------------------------------------
_SYMBOL_SUBS: list[tuple[re.Pattern, str | object]] = [
    (re.compile(r"(?<![\w])\*[ ]?(?=\d)"), " geboren "),
    (re.compile(r"†[ ]?"), " gestorben "),
    (re.compile(r"§§"), " Paragrafen "),
    (re.compile(r"§"), " Paragraf "),
    (re.compile(r"(?<![\w])#(?=\d)"), " Nummer "),
    (re.compile(r"#(?=[^\W\d_])"), " Hashtag "),
    (re.compile(r"#"), " "),
    (re.compile(r"@"), " at "),
    (re.compile(r"&"), " und "),
    (re.compile(r"(?<=\d)[ ]?%|[ ]?%"), " Prozent "),
    (re.compile(r"‰"), " Promille "),
    (re.compile(r"°C"), " Grad Celsius "),
    (re.compile(r"°F"), " Grad Fahrenheit "),
    (re.compile(r"°"), " Grad "),
    (re.compile(r"±"), " plus minus "),
    (re.compile(r"[≈~](?=[ ]?\d)"), " ungefähr "),
    (re.compile(r"≈"), " ungefähr "),
    (re.compile(r"≤"), " kleiner oder gleich "),
    (re.compile(r"≥"), " größer oder gleich "),
    (re.compile(r"(?<=[\s\d])<(?=[\s\d])"), " kleiner als "),
    (re.compile(r"(?<=[\s\d])>(?=[\s\d])"), " größer als "),
    (re.compile(r"∞"), " unendlich "),
    (re.compile(r"©"), " Copyright "),
    (re.compile(r"[®™]"), ""),
    (re.compile(r"[×·](?=[ ]?\d)|(?<=\d)[ ]?[×·]"), " mal "),
    (re.compile(r"÷"), " geteilt durch "),
    (re.compile(r"(?<=\d)[ ]?\+[ ]?(?=\d)"), " plus "),
    (re.compile(r"(?<![\w])\+(?=\d)"), " plus "),
    (re.compile(r"(?<=[\s\w])\+(?=[\s\w])"), " plus "),
    (re.compile(r"[ ]?=[ ]?"), " gleich "),
    (re.compile(r"µ|μ"), " mikro"),
    (re.compile(r"[€]"), " Euro "),
    (re.compile(r"\$"), " Dollar "),
    (re.compile(r"£"), " Pfund "),
    (re.compile(r"¥"), " Yen "),
    (re.compile(r"[²³]"), " "),
]


def _expand_symbols(s: str) -> str:
    for pat, rep in _SYMBOL_SUBS:
        s = pat.sub(rep, s)  # type: ignore[arg-type]
    return s


# ----------------------------------------------------------------------------------------------------------------
# Satzzeichen / Endbereinigung
# ----------------------------------------------------------------------------------------------------------------
_ALLOWED_RE = re.compile(r"[^A-Za-zÀ-ÖØ-öø-ɏḀ-ỿ0-9 \n.,;:!?'\-\x01\x02\x03]")
_BRACKET_CITE_RE = re.compile(r"\[\s*(?:\d+|[a-z]|\d+\s*[-–,]\s*\d+|Anm\.? ?\d+|vgl\.[^\]]*|[^\]]{0,3})\s*\]")
_BRACKET_OPEN_RE = re.compile(r"[(\[{]")
_BRACKET_CLOSE_RE = re.compile(r"[)\]}]")
_DASH_ISOLATED_RE = re.compile(r"(?:(?<=\s)|^)[-–]{1,3}(?=\s|$)")
_ELLIPSIS_RE = re.compile(r"\.{2,}")
_RUN_RE = re.compile(r"[ ]*(?:[.,;:!?\x01\x02\x03][ ]*)+")
_APOS_RE = re.compile(r"(?<![^\W\d_])'|'(?![^\W\d_])")
_HYPH_TRAIL_RE = re.compile(r"(?<=[^\W\d_])-(?=[ ]+(?:und|oder|bis|sowie)\b)")
_WS_RE = re.compile(r"[ ]{2,}")


def _run_cb(m: re.Match) -> str:
    run = m.group()
    s = m.string
    chars = [c for c in run if c in ".,;:!?\x01\x02\x03"]
    at_start = m.start() == 0 or s[:m.start()].strip() == ""
    at_end = m.end() >= len(s) or s[m.end():].strip() == ""
    term = [c for c in chars if c in ".!?\x03"]
    if term:
        sym = term[0]
        if sym == "\x03":
            nxt = s[m.end():m.end() + 1]
            sym = "," if nxt.islower() else "."
        # "?" oder "!" gewinnt vor "." wenn direkt benachbart
        for c in chars:
            if c in "?!":
                sym = c
                break
    elif any(c in ":;" for c in chars):
        sym = next(c for c in chars if c in ":;")
    elif "," in chars:
        sym = ","
    elif "\x01" in chars:
        sym = "," if not (at_start or at_end) else ""
    else:
        sym = "-" if not (at_start or at_end) else ""
    if at_start:
        return ""
    if sym in ("\x01",):
        sym = ""
    if sym == "-":
        return " - "
    return sym + ("" if at_end else " ")


def _finalize(s: str) -> str:
    s = _BRACKET_CITE_RE.sub(" ", s)
    s = _HYPH_TRAIL_RE.sub("", s)
    s = _BRACKET_OPEN_RE.sub(" \x01 ", s)
    s = _BRACKET_CLOSE_RE.sub(" \x01 ", s)
    s = _ELLIPSIS_RE.sub(" \x03 ", s)
    s = s.replace("–", "-")
    s = _DASH_ISOLATED_RE.sub("\x02", s)
    s = _ALLOWED_RE.sub(" ", s)
    s = _APOS_RE.sub("", s)
    s = re.sub(r"[ ]*\n[ ]*", " ", s)  # Zeilenumbrüche wurden vorher zu Satzzeichen
    s = _RUN_RE.sub(_run_cb, s)
    s = _WS_RE.sub(" ", s)
    s = s.replace("\x01", "").replace("\x02", "-").replace("\x03", ".")
    return s.strip()


_NL_RE = re.compile(r"[ ]*\n(?:[ ]*\n)+[ ]*")
_SINGLE_NL_RE = re.compile(r"(?<=[^\s.,;:!?])[ ]*\n[ ]*(?=[•●▪■◦‣▸►*\-–])")


def _handle_newlines(s: str) -> str:
    s = _NL_RE.sub(". ", s)
    return s


_NEEDS_RE = re.compile(r"[\d&+=@#§%°²³/\\|*<>~©®™†‰$€£¥…()\[\]{}\n^·•×÷±≈≤≥∞µμΩ_½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]|\.{2,}|[A-Za-z]\.[A-Za-z]|www\.|://|@")


def normalize(text: str) -> str:
    """Rohtext → vorlesbarer Text (siehe Modul-Docstring)."""
    if not text:
        return ""
    s = text
    if not s.isascii():
        s = unicodedata.normalize("NFC", s)
    s = _THIN_THOUSANDS_RE.sub("", s)
    s = s.translate(_TRANS)
    if "\n" in s:
        s = re.sub(r"[ ]*\n[ ]*(?=(?:[•●▪■◦‣▸►*]|[-–][ ]))", ", ", s)
        s = _BULLET_LINE_RE.sub("", s)
        s = _NUM_LIST_RE.sub("", s)
        s = _handle_newlines(s)
        s = s.replace("\n", " ")
    heavy = _NEEDS_RE.search(s) is not None
    if heavy and "[" in s:
        s = _BRACKET_CITE_RE.sub(" ", s)
    if heavy and "#" in s:
        s = re.sub(r"(?<![\w])#(?=\d)", "Nummer ", s)
    if heavy or "." in s:
        s = _EMAIL_RE.sub(_web_callback, s)
        s = _URL_RE.sub(_web_callback, s)
        s = _expand_abbreviations(s)
    if heavy:
        s = _REGNAL_RE.sub(_regnal_cb, s)
        s = _ROMAN_CUE_RE.sub(_roman_cue_cb, s)
        s = _ROMAN_ORD_RE.sub(_roman_ord_cb, s)
        s = _DATE_FULL_RE.sub(_date_full_cb, s)
        s = _DATE_ISO_RE.sub(_date_iso_cb, s)
        s = _DATE_NOYEAR_RE.sub(_date_noyear_cb, s)
        s = _TIME_UHR_RE.sub(_time_cb, s)
        s = _TIME_RE.sub(_time_cb, s)
        s = _RATIO_RE.sub(_ratio_cb, s)
        s = _UNI_FRAC_RE.sub(_unifrac_cb, s)
        s = _FRAC_RE.sub(_frac_cb, s)
        s = _VERSION_RE.sub(_version_cb, s)
        s = _EN_DEC_RE.sub(_endec_cb, s)
        s = _RANGE_RE.sub(_range_cb, s)
        s = _MINUS_RE.sub(" minus ", s)
        s = _DECADE_RE.sub(_decade_cb, s)
        s = _TIMES_RE.sub(_times_cb, s)
        s = _NUM_HYPH_RE.sub(_numhyph_cb, s)
        s = _LETTERDIGITLETTER_RE.sub(_ldl_cb, s)
        s = _LETTERDIGIT_RE.sub(_letterdigit_cb, s)
        s = _MULT_RE.sub(" mal ", s)
        if _HAS_DIGIT_RE.search(s):
            s = _process_numbers(s)
        s = _expand_symbols(s)
        s = s.replace("/", " ").replace("\\", " ").replace("|", " ").replace("_", " ")
        if _HAS_DIGIT_RE.search(s):
            s = re.sub(r"\d+", lambda m: N.digits(m.group()), s)
    return _finalize(s)
