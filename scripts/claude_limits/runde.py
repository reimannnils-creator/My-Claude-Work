"""Eine Stunde lang alle 5 Minuten abfragen (xx:00, xx:05, …, xx:55).

Hintergrund: Geplante Läufe in der Cloud dürfen nur stündlich starten. Ein stündlicher
Lauf ruft deshalb innerhalb seiner Stunde zwölfmal tick.py auf. Jede Zeile der Ausgabe
ist eine JSON-Zeile aus tick.py, die Zeitfenster-Logik entscheidet bei jedem Termin.

Beispiele:
  python3 runde.py --stunde 2026-12-19T10 --ausgabe /pfad/limits.jsonl
  python3 runde.py --stunde 2026-12-19T10 --ausgabe /pfad/limits.jsonl --ohne-warten --trocken
"""

from __future__ import annotations

import argparse
import contextlib
import io
import json
import sys
import time
from datetime import datetime, timedelta

from tick import main as tick_main
from zeitfenster import BERLIN


def termine_der_stunde(stunde: datetime) -> list[datetime]:
    basis = stunde.replace(minute=0, second=0, microsecond=0)
    return [basis + timedelta(minutes=m) for m in range(0, 60, 5)]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--stunde", help="Stunde als ISO-Wert, z. B. 2026-12-19T10 (Hamburg-Zeit). Standard: jetzt")
    parser.add_argument("--ausgabe", required=True, help="Datei, in die jede tick-Zeile angehängt wird")
    parser.add_argument("--trocken", action="store_true", help="tick nur mit --trocken aufrufen")
    parser.add_argument("--ohne-warten", action="store_true", help="Nicht bis zu den Terminen warten (zum Testen)")
    args = parser.parse_args(argv)

    if args.stunde:
        stunde = datetime.fromisoformat(args.stunde).replace(tzinfo=BERLIN)
    else:
        stunde = datetime.now(BERLIN)

    with open(args.ausgabe, "a", encoding="utf-8") as ausgabe:
        for termin in termine_der_stunde(stunde):
            if not args.ohne_warten:
                wartezeit = (termin - datetime.now(BERLIN)).total_seconds()
                if wartezeit > 0:
                    time.sleep(wartezeit)
            befehl = ["--jetzt", termin.strftime("%Y-%m-%dT%H:%M")]
            if args.trocken:
                befehl.append("--trocken")
            puffer = io.StringIO()
            with contextlib.redirect_stdout(puffer):
                tick_main(befehl)
            zeile = puffer.getvalue().strip()
            json.loads(zeile)  # sicherstellen, dass die Ausgabe gültiges JSON ist
            ausgabe.write(zeile + "\n")
            ausgabe.flush()
    return 0


if __name__ == "__main__":
    sys.exit(main())
