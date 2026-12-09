# Format „bettervok-kurs“ (Version 1)

```
Kurs.zip
├── course.json
└── audio/
    ├── latein12-w001.mp3
    └── …
```
Die ZIP darf auch einen einzigen Ordner enthalten (`Mein Kurs/course.json`). Nur Dateien direkt in `audio/` zählen, ohne Unterordner.

## course.json
| Feld | Pflicht | Bedeutung |
|---|---|---|
| `format` | nein | wenn da: `"bettervok-kurs"` |
| `version` | nein | `1` |
| `title` | ja | Name des Kurses |
| `subject` | nein | Fach-Kürzel: `la` `en` `fr` `es` `it` `ma` `de` `bio` `ge` `ch` `ph` `geo` `ek` (sonst wählt Nils beim Import) |
| `kind` | nein | `vocab` (Standard) oder `qa` |
| `color` | nein | Farbe des Kurses, z. B. `green`, `purple`; sonst Standard |
| `units` | ja | Liste von Einheiten (mindestens eine mit gültigen Karten) |
| `tasks` | nein | Liste fertiger Aufgaben |

### Einheit
`{ "id": "u1", "title": "Lektion 12", "cards": [ … ] }`

### Karte
| Feld | Pflicht | Bedeutung |
|---|---|---|
| `id` | empfohlen | stabile Kennung, z. B. `w001`. Doppelte IDs: die zweite Karte wird übersprungen |
| `a` | ja | Begriff in der Lernsprache |
| `b` | ja | Bedeutung |
| `ex` | nein | `["Satz", "Übersetzung"]` |
| `pos` | nein | Wortart (Nomen, Verb …) |
| `gender` | nein | `m`, `f`, `n` |
| `forms` | nein | Formen (z. B. Genitiv) |
| `parts` | nein | Stammformen als Liste |
| `mnemonic` | nein | Eselsbrücke |
| `audio` | nein | Dateiname in `audio/`: Wort gesprochen (Sprache von `a`) |
| `exAudio` | nein | Dateiname: Beispielsatz gesprochen |

Fehlt die genannte Audio-Datei, bleibt die Karte, nur ohne Aufnahme (Hinweis beim Import).

### Aufgabe
Pflicht bei jeder: `id`, `type`, `words` (mindestens eine Karten-ID, alle müssen existieren).
Optional bei jeder: `character`, `unit`, `tip`, `audio`, `explanation`, `level` (1–3).

| `type` | zusätzlich nötig | Bedeutung |
|---|---|---|
| `choose` | `prompt`, `options` (2–5, ohne Doppelte), `answer` (steht in `options`); `subject` optional | Auswahl |
| `trueFalse` | `statement`, `yes` (true/false); `prompt` optional | Stimmt das? |
| `gender` | wie `choose` | Genus wählen |
| `forms` | wie `choose` | Form wählen |
| `oddOne` | wie `choose` | Was passt nicht? |
| `listen` | `options`, `answer`, `audio` (Pflicht); `prompt` optional | Hören und wählen |
| `write` | `prompt`, `answer`; `subject` optional | Antwort eintippen |
| `parts` | `prompt`, `answer`; `subject` optional (z. B. `"amare, amo, ___"`) | Form ergänzen |
| `numeric` | `prompt`, `answer` (muss eine Zahl sein, z. B. `"5"`, `"3,5"`) | Rechnen |
| `explain` | `prompt`, `answer` | Erklären (die KI bewertet frei, sonst Regeln) |
| `order` | `items` (3–6, verschieden, in RICHTIGER Reihenfolge); `prompt` optional | Reihenfolge |
| `sort` | `groups` (genau 2), `items` (4–8), `itemGroups` (je Element die Gruppe) | In zwei Gruppen sortieren |
| `speak` | nur `words` (+ optional `prompt`) | Sprechen; das Wort der ersten Karte wird verlangt |

`character`: `piks` `flitz` `baer` `fuchs` `nuss` `bruno` `otti` `rocco` `tilda` `hoppel` (klein geschrieben). Unbekannt = Aufgabe wird übersprungen.

Aufgaben mit Fehlern werden beim Import übersprungen und gemeldet. Karten, die in keiner Aufgabe vorkommen, sind kein Fehler: für sie baut die App die üblichen Aufgaben selbst.
