"""Ein Lauf: Messung holen und öffentlich auf dem Branch limits-data ablegen.

Ergebnis (öffentlich lesbar, ohne Anmeldung):
  https://raw.githubusercontent.com/reimannnils-creator/My-Claude-Work/limits-data/latest.json

Ablauf: tick.py fragt ab (nur im Zeitfenster). Bei OK wird der Verlauf in latest.json
fortgeschrieben, committet und gepusht. Bei konkurrierenden Läufen wird bis zu fünfmal
neu geholt und erneut angehängt.

Aufruf:  python3 publish.py                 # echter Lauf
         python3 publish.py --ohne-push     # nur ausgeben, nichts pushen
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path

from tick import main as tick_main
from zeitfenster import BERLIN
import contextlib
import io

HERE = Path(__file__).resolve().parent
BRANCH = "limits-data"
MAX_VERLAUF = 60
VERSUCHE = 5
GIT_ID = ["-c", "user.name=Claude Limits", "-c", "user.email=limits@users.noreply.github.com"]


def git(*args: str, cwd: Path | None = None, check: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, check=check)


def remote_url() -> str:
    return git("remote", "get-url", "origin", cwd=HERE).stdout.strip()


def tick_ergebnis() -> dict:
    puffer = io.StringIO()
    with contextlib.redirect_stdout(puffer):
        tick_main([])
    return json.loads(puffer.getvalue().strip().splitlines()[-1])


def zeile(rec: dict) -> dict:
    """Macht aus der tick-Ausgabe einen stabilen, lesbaren Eintrag."""
    def reset(unix: int) -> str:
        return datetime.fromtimestamp(unix, BERLIN).strftime("%Y-%m-%d %H:%M")

    return {
        "zeit": rec["zeit"],
        "gemessen_um": rec["gemessen_um"],
        "grund": rec["grund"],
        "fuenf_prozent": rec["5_stunden"]["auslastung_prozent"],
        "fuenf_reset": reset(rec["5_stunden"]["reset_unix"]),
        "woche_prozent": rec["woche"]["auslastung_prozent"],
        "woche_reset": reset(rec["woche"]["reset_unix"]),
    }


def aktualisiere(ordner: Path, neu: dict) -> dict:
    """Schreibt latest.json im Ordner fort und liefert den Inhalt."""
    pfad = ordner / "latest.json"
    verlauf: list[dict] = []
    if pfad.exists():
        verlauf = json.loads(pfad.read_text(encoding="utf-8")).get("verlauf", [])
    verlauf = [e for e in verlauf if e.get("zeit") != neu["zeit"]]  # keine Doppelten
    verlauf.append(neu)
    verlauf = verlauf[-MAX_VERLAUF:]
    inhalt = {
        "aktualisiert": datetime.now(BERLIN).strftime("%Y-%m-%d %H:%M:%S %Z"),
        "hinweis": "Auslastung in Prozent. Reset in Hamburg-Zeit. Nur Zeitfenster werden gemessen.",
        "letzte_messung": neu,
        "verlauf": verlauf,
    }
    pfad.write_text(json.dumps(inhalt, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    readme = ordner / "README.md"
    if not readme.exists():
        readme.write_text(
            "# Claude-Limits (öffentlich)\n\n"
            "Aktueller Stand: latest.json. Wird alle 5 Minuten in den Zeitfenstern aktualisiert.\n",
            encoding="utf-8",
        )
    return inhalt


def veroeffentlichen(neu: dict) -> dict:
    url = remote_url()
    letzter_fehler = ""
    for versuch in range(1, VERSUCHE + 1):
        with tempfile.TemporaryDirectory() as tmp:
            ordner = Path(tmp) / "daten"
            holen = git("clone", "--depth", "1", "--branch", BRANCH, url, str(ordner), check=False)
            if holen.returncode != 0:
                # Branch gibt es noch nicht: leeres Repo anlegen
                ordner.mkdir(parents=True)
                git("init", "-q", "-b", BRANCH, cwd=ordner)
                git("remote", "add", "origin", url, cwd=ordner)
            inhalt = aktualisiere(ordner, neu)
            git("add", "latest.json", "README.md", cwd=ordner)
            if git("diff", "--cached", "--quiet", cwd=ordner, check=False).returncode == 0:
                return inhalt  # nichts geändert
            git(*GIT_ID, "commit", "-q", "-m", f"Messung {neu['zeit']}", cwd=ordner)
            push = git("push", "-q", "origin", f"HEAD:{BRANCH}", cwd=ordner, check=False)
            if push.returncode == 0:
                return inhalt
            letzter_fehler = push.stderr.strip()[:300]
    raise RuntimeError(f"Push nach {VERSUCHE} Versuchen fehlgeschlagen: {letzter_fehler}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--ohne-push", action="store_true")
    args = parser.parse_args(argv)

    rec = tick_ergebnis()
    if rec["status"] != "OK":
        print(json.dumps(rec, ensure_ascii=False))
        return 0 if rec["status"] == "SKIP" else 1

    neu = zeile(rec)
    if args.ohne_push:
        print(json.dumps(neu, ensure_ascii=False))
        return 0
    inhalt = veroeffentlichen(neu)
    print(json.dumps({"status": "VEROEFFENTLICHT", "zeit": neu["zeit"],
                      "fuenf_prozent": neu["fuenf_prozent"], "woche_prozent": neu["woche_prozent"],
                      "verlauf_laenge": len(inhalt["verlauf"])}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
