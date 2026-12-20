"""Zeitfenster-Logik: wann soll das Claude-Limit abgefragt werden?

Regeln (Uhrzeit in Hamburg = Europe/Berlin):
- Wochenende und Weihnachtsferien: 13:00 bis 20:00 Uhr.
- Sonstiger Feiertag, sonstige Ferien oder schulfreier Tag: 07:00 bis 20:30 Uhr.
- Schultag (Mo, Di, Do, Fr): 07:00 bis 08:00 Uhr und 14:00 bis 20:00 Uhr.
- Schultag Mittwoch: 07:00 bis 08:00 Uhr und 12:00 bis 20:00 Uhr.
- Abfrage nur auf dem 5-Minuten-Raster (xx:00, xx:05, ...). Die Endzeit ist inklusive.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

BERLIN = ZoneInfo("Europe/Berlin")  # Hamburg liegt in dieser Zeitzone
CALENDAR_PATH = Path(__file__).resolve().parent / "ferien_hamburg.json"
RASTER_MINUTEN = 5

Fenster = tuple[tuple[int, int], tuple[int, int]]  # ((h, m), (h, m))

FREI_FENSTER: list[Fenster] = [((7, 0), (20, 30))]
WOCHENENDE_WEIHNACHT_FENSTER: list[Fenster] = [((13, 0), (20, 0))]
SCHULTAG_FENSTER: list[Fenster] = [((7, 0), (8, 0)), ((14, 0), (20, 0))]
MITTWOCH_FENSTER: list[Fenster] = [((7, 0), (8, 0)), ((12, 0), (20, 0))]


def ostersonntag(jahr: int) -> date:
    """Gauß/Meeus-Algorithmus für den gregorianischen Ostersonntag."""
    a = jahr % 19
    b, c = divmod(jahr, 100)
    d, e = divmod(b, 4)
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = divmod(c, 4)
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l) // 451
    monat = (h + l - 7 * m + 114) // 31
    tag = ((h + l - 7 * m + 114) % 31) + 1
    return date(jahr, monat, tag)


def feiertage_hamburg(jahr: int) -> set[date]:
    """Gesetzliche Feiertage in Hamburg, die auf einen Werktag fallen können."""
    ostern = ostersonntag(jahr)
    return {
        date(jahr, 1, 1),                        # Neujahr
        ostern - timedelta(days=2),              # Karfreitag
        ostern + timedelta(days=1),              # Ostermontag
        date(jahr, 5, 1),                        # Tag der Arbeit
        ostern + timedelta(days=39),             # Christi Himmelfahrt
        ostern + timedelta(days=50),             # Pfingstmontag
        date(jahr, 10, 3),                       # Tag der Deutschen Einheit
        date(jahr, 10, 31),                      # Reformationstag (Hamburg)
        date(jahr, 12, 25),                      # 1. Weihnachtstag
        date(jahr, 12, 26),                      # 2. Weihnachtstag
    }


@dataclass(frozen=True)
class Kalender:
    ferien: tuple[tuple[date, date, str], ...]
    schulfrei: dict[date, str]

    @classmethod
    def laden(cls, pfad: Path = CALENDAR_PATH) -> "Kalender":
        daten = json.loads(pfad.read_text(encoding="utf-8"))
        ferien = tuple(
            (date.fromisoformat(f["von"]), date.fromisoformat(f["bis"]), f["name"])
            for f in daten["ferien"]
        )
        schulfrei = {
            date.fromisoformat(s["datum"]): s["name"] for s in daten["schulfreie_tage"]
        }
        return cls(ferien, schulfrei)


@dataclass(frozen=True)
class Tagesplan:
    art: str        # "frei" oder "schule"
    grund: str
    fenster: list[Fenster]


def tagesplan(tag: date, kalender: Kalender) -> Tagesplan:
    if tag.weekday() >= 5:
        return Tagesplan("frei", "Wochenende", WOCHENENDE_WEIHNACHT_FENSTER)
    for von, bis, name in kalender.ferien:
        if von <= tag <= bis and "Weihnachtsferien" in name:
            return Tagesplan("frei", name, WOCHENENDE_WEIHNACHT_FENSTER)
    if tag in feiertage_hamburg(tag.year):
        return Tagesplan("frei", "Feiertag", FREI_FENSTER)
    if tag in kalender.schulfrei:
        return Tagesplan("frei", kalender.schulfrei[tag], FREI_FENSTER)
    for von, bis, name in kalender.ferien:
        if von <= tag <= bis:
            return Tagesplan("frei", name, FREI_FENSTER)
    if tag.weekday() == 2:  # Mittwoch
        return Tagesplan("schule", "Schultag Mittwoch", MITTWOCH_FENSTER)
    return Tagesplan("schule", "Schultag", SCHULTAG_FENSTER)


def auf_raster(zeit: datetime) -> datetime:
    """Rundet auf die nächste 5-Minuten-Marke (Sekunden fallen weg).

    Geplante Läufe starten oft einige Minuten nach dem Termin. Die Rundung fängt
    das ab, ohne die Fensterprüfung zu lockern.
    """
    basis = zeit.replace(second=0, microsecond=0)
    rest = basis.minute % RASTER_MINUTEN
    if rest == 0:
        return basis
    if rest * 2 >= RASTER_MINUTEN:
        return basis + timedelta(minutes=RASTER_MINUTEN - rest)
    return basis - timedelta(minutes=rest)


def _hm(zeit: tuple[int, int]) -> str:
    return f"{zeit[0]:02d}:{zeit[1]:02d}"


def soll_abgefragt_werden(jetzt: datetime, kalender: Kalender) -> tuple[bool, str]:
    """Gibt (True/False, Begründung) zurück. Ohne Zeitzone gilt Hamburg-Zeit."""
    lokal = jetzt.astimezone(BERLIN) if jetzt.tzinfo else jetzt.replace(tzinfo=BERLIN)
    if lokal.minute % RASTER_MINUTEN != 0:
        return False, f"{lokal:%H:%M} liegt nicht auf dem 5-Minuten-Raster"
    plan = tagesplan(lokal.date(), kalender)
    uhrzeit = (lokal.hour, lokal.minute)
    for start, ende in plan.fenster:
        if start <= uhrzeit <= ende:
            return True, f"{plan.grund}, Fenster {_hm(start)}–{_hm(ende)}"
    erlaubt = ", ".join(f"{_hm(a)}–{_hm(b)}" for a, b in plan.fenster)
    return False, f"{plan.grund}, außerhalb der Fenster ({erlaubt})"
