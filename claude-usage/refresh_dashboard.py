"""Erzeugt die Daten fuer das Claude-Nutzung-Dashboard auf claude.ai.

Fragt per Claude Code das 5-Stunden- und das Wochenlimit ab und schreibt:
  usage.json    aktueller Stand, eine Zeile pro Limit
  history.json  Verlauf (letzte 14 Tage), eine Zeile pro Abfrage

Aufruf: python3 refresh_dashboard.py OUT_DIR [ALTER_VERLAUF.json]
"""
import datetime as dt
import json
import pathlib
import subprocess
import sys

NAMEN = {
    "five_hour": "5-Stunden-Limit",
    "seven_day": "Wochenlimit",
    "seven_day_opus": "Wochenlimit Opus",
    "seven_day_sonnet": "Wochenlimit Sonnet",
}
VERLAUF_TAGE = 14


def iso(ts):
    return dt.datetime.fromtimestamp(ts, dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def abfragen():
    out = subprocess.run(
        ["claude", "-p", "Antworte nur mit: ok", "--model", "haiku",
         "--output-format", "stream-json", "--verbose"],
        capture_output=True, text=True, timeout=180,
    ).stdout
    for zeile in out.splitlines():
        try:
            msg = json.loads(zeile)
        except json.JSONDecodeError:
            continue
        if msg.get("type") == "rate_limit_event":
            return msg["rate_limit_info"]
    sys.exit("Kein rate_limit_event erhalten.")


def main():
    out_dir = pathlib.Path(sys.argv[1])
    out_dir.mkdir(parents=True, exist_ok=True)
    alt = []
    if len(sys.argv) > 2 and pathlib.Path(sys.argv[2]).is_file():
        try:
            alt = json.loads(pathlib.Path(sys.argv[2]).read_text())
        except json.JSONDecodeError:
            alt = []

    info = abfragen()
    jetzt = dt.datetime.now(dt.timezone.utc)
    stand = jetzt.strftime("%Y-%m-%dT%H:%M:%SZ")
    fenster = info.get("unifiedWindows", {})

    usage = [{
        "limit": key,
        "name": NAMEN.get(key, key),
        "prozent": round(w.get("utilization", 0) * 100, 1),
        "reset": iso(w["resetsAt"]),
        "status": w.get("status", "allowed"),
        "zusatznutzung": bool(info.get("isUsingOverage")),
        "stand": stand,
    } for key, w in fenster.items()]

    zeile = {"zeit": stand}
    for key, w in fenster.items():
        zeile[key] = round(w.get("utilization", 0) * 100, 1)
    grenze = (jetzt - dt.timedelta(days=VERLAUF_TAGE)).strftime("%Y-%m-%dT%H:%M:%SZ")
    verlauf = [z for z in alt if isinstance(z, dict) and z.get("zeit", "") >= grenze] + [zeile]

    (out_dir / "usage.json").write_text(json.dumps(usage, ensure_ascii=False, indent=1))
    (out_dir / "history.json").write_text(json.dumps(verlauf, ensure_ascii=False, indent=1))
    print(json.dumps({"usage": usage, "verlaufZeilen": len(verlauf)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
