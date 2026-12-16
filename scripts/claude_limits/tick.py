"""Ein Abfrage-Durchlauf (wird alle 5 Minuten aufgerufen).

Ausgabe ist immer genau eine JSON-Zeile:
- status "SKIP": außerhalb der Zeitfenster, es wurde nichts abgefragt (kostet nichts).
- status "OK": Limits gelesen, Feld memory_zeile ist der Text für die Erinnerung.
- status "FEHLER": Abfrage gescheitert, Feld grund enthält die Ursache.

Beispiele:
  python3 tick.py                       # echte Uhrzeit, fragt nur im Fenster ab
  python3 tick.py --jetzt 2026-12-19T08:00 --trocken   # nur Fensterprüfung
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from datetime import datetime

from probe import ProbeFehler, fuehre_probe_aus
from zeitfenster import BERLIN, Kalender, auf_raster, soll_abgefragt_werden


def _dezimal(wert: float) -> str:
    return f"{wert:.1f}".replace(".", ",")


def erinnerungszeile(jetzt: datetime, grund: str, limits: dict) -> str:
    fuenf = limits["fuenf_stunden"]
    woche = limits["woche"]
    reset_fuenf = datetime.fromtimestamp(fuenf["reset_unix"], BERLIN)
    reset_woche = datetime.fromtimestamp(woche["reset_unix"], BERLIN)
    return (
        f"{jetzt:%d.%m.%Y %H:%M} · {grund} · "
        f"5-Std-Limit: {_dezimal(fuenf['auslastung_prozent'])} % "
        f"(Reset {reset_fuenf:%d.%m. %H:%M}) · "
        f"Wochen-Limit: {_dezimal(woche['auslastung_prozent'])} % "
        f"(Reset {reset_woche:%d.%m. %H:%M})"
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--jetzt", help="Testzeit als ISO-Wert, z. B. 2026-12-19T08:00 (Hamburg-Zeit)")
    parser.add_argument("--trocken", action="store_true", help="Nur Zeitfenster prüfen, keine Abfrage")
    args = parser.parse_args(argv)

    jetzt = datetime.fromisoformat(args.jetzt) if args.jetzt else datetime.now(BERLIN)
    if jetzt.tzinfo is None:
        jetzt = jetzt.replace(tzinfo=BERLIN)
    jetzt = jetzt.astimezone(BERLIN)
    if not args.jetzt:
        # Geplanter Lauf: auf die nächste 5-Minuten-Marke runden, Messzeit bleibt unten erhalten.
        jetzt = auf_raster(jetzt)
    zeit = f"{jetzt:%Y-%m-%d %H:%M}"

    kalender = Kalender.laden()
    ja, grund = soll_abgefragt_werden(jetzt, kalender)
    if not ja:
        print(json.dumps({"status": "SKIP", "zeit": zeit, "grund": grund}, ensure_ascii=False))
        return 0
    if args.trocken:
        print(json.dumps({"status": "WOULD_POLL", "zeit": zeit, "grund": grund}, ensure_ascii=False))
        return 0

    try:
        limits = fuehre_probe_aus()
    except (ProbeFehler, OSError, subprocess.TimeoutExpired) as fehler:
        print(json.dumps({"status": "FEHLER", "zeit": zeit, "grund": str(fehler)[:300]}, ensure_ascii=False))
        return 1

    # "zeit" ist der Planzeitpunkt (Fenster-Prüfung), "gemessen_um" die tatsächliche Messzeit.
    gemessen = datetime.now(BERLIN)
    ausgabe = {
        "status": "OK",
        "zeit": zeit,
        "gemessen_um": f"{gemessen:%Y-%m-%d %H:%M}",
        "grund": grund,
        "5_stunden": limits["fuenf_stunden"],
        "woche": limits["woche"],
        "memory_zeile": erinnerungszeile(gemessen, grund, limits),
    }
    print(json.dumps(ausgabe, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
