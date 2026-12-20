# Claude-Limits alle 5 Minuten erfassen (Hamburg-Zeitfenster)

Liest das 5-Stunden-Limit und das Wochen-Limit des Kontos aus und zeigt, wann die Abfrage laufen soll.

## Zeitfenster (Europe/Berlin)

| Tag | Fenster |
|---|---|
| Samstag, Sonntag | 13:00–20:00 |
| Weihnachtsferien | 13:00–20:00 |
| Andere Ferien, Feiertag, schulfreier Tag | 07:00–20:30 |
| Schultag Mo, Di, Do, Fr | 07:00–08:00 und 14:00–20:00 |
| Schultag Mi | 07:00–08:00 und 12:00–20:00 |

Die Abfrage läuft nur auf dem 5-Minuten-Raster (xx:00, xx:05, …). Die Endzeit ist inklusive.
Ferientermine stehen in `ferien_hamburg.json` und können dort gepflegt werden.

## Dateien

- `tick.py`: ein Durchlauf. Gibt immer eine JSON-Zeile aus (`SKIP`, `OK` oder `FEHLER`).
- `runde.py`: eine Stunde lang, zwölf Termine (xx:00 bis xx:55). Schreibt jede tick-Zeile in eine JSON-Lines-Datei. Geplante Cloud-Läufe dürfen nur stündlich starten, deshalb läuft die 5-Minuten-Abfrage innerhalb jeder Stunde.
- `zeitfenster.py`: Fensterlogik, Feiertage (inkl. Osterberechnung), Ferienkalender.
- `probe.py`: liest die Limits über `claude -p` im Stream-JSON-Format aus. Das Ereignis `rate_limit_event` enthält `unifiedWindows.five_hour` und `unifiedWindows.seven_day`.
- `ferien_hamburg.json`: Ferien- und schulfreie Tage.
- `test_claude_limits.py`: Tests.

## Benutzung

```bash
cd scripts/claude_limits
python3 -m unittest test_claude_limits          # Tests
python3 tick.py --jetzt 2026-12-19T10:00 --trocken   # nur Fensterprüfung
python3 tick.py                                   # echte Abfrage, falls im Fenster
python3 runde.py --stunde 2026-12-19T10 --ausgabe /tmp/limits.jsonl   # eine Stunde, alle 5 Min
```

Der geplante Lauf startet stündlich (Europe/Berlin, 07–20 Uhr) und ruft `runde.py` für diese Stunde auf.

## Kosten

Jede echte Abfrage ist ein minimaler Modellaufruf (Haiku, keine Tools, rund 1 100 Cache-Tokens). Er zählt aber mit auf das Kontingent, das er misst. `SKIP` kostet nichts.
