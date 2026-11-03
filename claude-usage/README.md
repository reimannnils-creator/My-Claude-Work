# Claude-Nutzung

Zeigt auf Knopfdruck dein 5-Stunden- und Wochenlimit von Claude als Seite im Browser.

## Starten

Voraussetzung: Python 3 und Claude Code (`claude`), installiert und angemeldet.

```bash
python3 server.py
```

Der Browser öffnet `http://localhost:8765`. Dort auf **Nutzung abrufen** klicken.

## Gut zu wissen

- `index.html` allein reicht nicht: Der Browser darf `claude` nicht selbst starten, das macht `server.py`.
- Der Server läuft nur auf deinem Rechner (`127.0.0.1`).
- Jede Abfrage verbraucht selbst ein kleines bisschen Nutzung. Deshalb wird das Ergebnis 60 Sekunden zwischengespeichert.
