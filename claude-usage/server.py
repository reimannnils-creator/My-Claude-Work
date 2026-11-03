"""Kleiner lokaler Server fuer index.html: liefert die Claude-Nutzungslimits.

Start:  python3 server.py
Dann oeffnet sich http://localhost:8765 im Browser.

Der Server laeuft nur auf diesem Rechner (127.0.0.1). Pro Abfrage startet er einen
winzigen Claude-Code-Aufruf (Modell haiku) und liest das offizielle rate_limit_event.
Jede Abfrage verbraucht selbst ein kleines bisschen Nutzung, deshalb wird das
Ergebnis 60 Sekunden zwischengespeichert. Voraussetzung: Claude Code ist installiert
und angemeldet (Befehl `claude`).
"""
import http.server
import json
import pathlib
import subprocess
import threading
import time
import webbrowser

PORT = 8765
CACHE_SEKUNDEN = 60
HTML = pathlib.Path(__file__).with_name("index.html")

_lock = threading.Lock()
_cache = {"zeit": 0.0, "info": None}


def nutzung_abfragen():
    proc = subprocess.run(
        ["claude", "-p", "Antworte nur mit: ok", "--model", "haiku",
         "--output-format", "stream-json", "--verbose"],
        capture_output=True, text=True, timeout=120,
    )
    for zeile in proc.stdout.splitlines():
        try:
            msg = json.loads(zeile)
        except json.JSONDecodeError:
            continue
        if msg.get("type") == "rate_limit_event":
            return msg["rate_limit_info"]
    raise RuntimeError("Claude Code hat keine Limit-Daten geliefert. "
                       "Ist es angemeldet? (Im Terminal einmal `claude` starten.)")


class Handler(http.server.BaseHTTPRequestHandler):
    def _send(self, code, body, typ):
        daten = body.encode() if isinstance(body, str) else body
        self.send_response(code)
        self.send_header("Content-Type", typ)
        self.send_header("Content-Length", str(len(daten)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(daten)

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            self._send(200, HTML.read_bytes(), "text/html; charset=utf-8")
        elif self.path == "/api/usage":
            with _lock:
                jetzt = time.time()
                alter = jetzt - _cache["zeit"]
                try:
                    if _cache["info"] is None or alter >= CACHE_SEKUNDEN:
                        _cache["info"], _cache["zeit"], cached = nutzung_abfragen(), jetzt, False
                    else:
                        cached = True
                    antwort = {"info": _cache["info"], "fetchedAt": _cache["zeit"], "cached": cached,
                               "cacheLeft": max(0, round(CACHE_SEKUNDEN - (jetzt - _cache["zeit"])))}
                    self._send(200, json.dumps(antwort), "application/json")
                except FileNotFoundError:
                    self._send(500, json.dumps({"error": "Der Befehl `claude` wurde nicht gefunden. "
                                                         "Ist Claude Code installiert?"}), "application/json")
                except Exception as e:  # noqa: BLE001
                    self._send(500, json.dumps({"error": str(e)}), "application/json")
        else:
            self._send(404, "Nicht gefunden", "text/plain; charset=utf-8")

    def log_message(self, *args):
        pass  # Konsole ruhig halten


if __name__ == "__main__":
    server = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    url = f"http://localhost:{PORT}"
    print(f"Claude-Nutzung laeuft auf {url}  (Beenden mit Strg+C)")
    threading.Timer(0.5, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nBeendet.")
