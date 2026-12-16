"""Liest die Abo-Limits (5-Stunden-Fenster und Wochen-Limit) über die Claude Code CLI aus.

Mechanik: Ein minimaler Aufruf mit `claude -p` im Stream-JSON-Format liefert ein
Ereignis `rate_limit_event` mit `unifiedWindows.five_hour` und `unifiedWindows.seven_day`.
Der Aufruf verbraucht nur wenige Tokens: keine Tools, keine MCP-Server, kein Sitzungsspeicher.
"""

from __future__ import annotations

import json
import subprocess
from typing import Iterable

PROBE_BEFEHL = [
    "claude", "-p", "ok",
    "--model", "haiku",
    "--output-format", "stream-json",
    "--verbose",
    "--max-turns", "1",
    "--tools", "",
    "--system-prompt", "Antworte nur mit OK.",
    "--no-session-persistence",
    "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}',
    "--setting-sources", "",
    "--disable-slash-commands",
]


class ProbeFehler(RuntimeError):
    """Die CLI hat kein auswertbares Limit-Ereignis geliefert."""


def lese_limits(zeilen: Iterable[str]) -> dict | None:
    """Nimmt das letzte vollständige rate_limit_event aus den Stream-JSON-Zeilen."""
    letzte = None
    for zeile in zeilen:
        zeile = zeile.strip()
        if not zeile:
            continue
        try:
            obj = json.loads(zeile)
        except json.JSONDecodeError:
            continue
        if obj.get("type") != "rate_limit_event":
            continue
        info = obj.get("rate_limit_info") or {}
        fenster = info.get("unifiedWindows") or {}
        fuenf = fenster.get("five_hour")
        woche = fenster.get("seven_day")
        if not fuenf or not woche:
            continue
        letzte = {
            "status": info.get("status"),
            "fuenf_stunden": {
                "auslastung_prozent": round(float(fuenf["utilization"]) * 100, 1),
                "reset_unix": int(fuenf["resetsAt"]),
                "status": fuenf.get("status"),
            },
            "woche": {
                "auslastung_prozent": round(float(woche["utilization"]) * 100, 1),
                "reset_unix": int(woche["resetsAt"]),
                "status": woche.get("status"),
            },
        }
    return letzte


def fuehre_probe_aus(timeout: int = 180) -> dict:
    ergebnis = subprocess.run(
        PROBE_BEFEHL, capture_output=True, text=True, timeout=timeout
    )
    limits = lese_limits(ergebnis.stdout.splitlines())
    if limits is None:
        raise ProbeFehler(
            f"Kein rate_limit_event (Exit {ergebnis.returncode}). "
            f"stderr: {ergebnis.stderr.strip()[:300]}"
        )
    return limits
