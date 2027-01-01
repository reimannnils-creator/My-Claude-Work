# Container-Baukasten

Offline-Editor für Minecraft-Container-Fenster im Vanilla-Stil: eine einzige
`index.html` mit 36 Vorlagen, Slots, Icons, Item-Silhouetten, Pixelschrift,
Rückgängig, JSON speichern/laden und PNG-Export. Maus, Tastatur und Touch.

## Erweiterungen

- **Wechsel-Animation:** Silhouetten oder Items wechseln in ausgewählten oder
  allen Slots durch; was mitwechselt, wird angetippt („Alle auswählen“).
- **Testen:** Items in Slots legen. **Scripte** legen fest, was dann passiert
  (je Slot und Item, per Befehlszeilen oder durch Aufnehmen von Änderungen).
- **Eigene Items** mit Verzauberungen, Beschreibung und simuliertem Script.
- **Eigene Texturen** hochladen, daraus Silhouetten erzeugen; Asset-Import aus
  `.zip`, `.mcaddon` oder `.mcpack`. Die drei Scherben (Wucht, Durchbruch,
  Windstoß) sind bis zum Import eingefärbte Platzhalter.
- **Farbschemas:** sechs fertige, jede Farbe einzeln, eigene speichern.
- **Claude-Chat** (Text und Sprache): ändert den Container über strukturierte
  Aktionen. Nur dafür braucht es Internet und einen eigenen API-Key, der in der
  Oberfläche eingetragen wird und im `localStorage` bleibt (löschbar). Im Repo,
  in der HTML-Datei und in gespeicherten JSON-Dateien steht kein Key.

Eigene Texturen und Add-on-Dateien gehören nicht ins Repo (`.gitignore`).

## Bauen

Die `index.html` enthält Mojang-Texturen und liegt deshalb nicht im Repo.

```bash
git clone --depth 1 https://github.com/Mojang/bedrock-samples
python3 build/build.py bedrock-samples index.html
```

Python 3 genügt, es werden keine Bibliotheken gebraucht.

| Datei | Aufgabe |
|---|---|
| `build/jsonui.py` | kleiner Rechner für die Original-Layouts (`ui/*.json`) |
| `build/templates.py` | die 36 Vorlagen und eigene Regeln für Laufzeit-Inhalte |
| `build/src/` | Editor (HTML, CSS, JavaScript, eigene Pixelschrift) |
| `build/src/lib.js` | eigene Items, Texturen, Asset-Import |
| `build/src/features.js` | Animation, Farbschemas, Scripte, Testmodus |
| `build/src/chat.js` | Claude-API, Werkzeug-Aktionen, Sprache |
| `tests/funktionstest.js` | Bedienung im Headless-Chromium (Desktop, 390 px, iPad) |
| `tests/erweiterungen.js` | neue Funktionen; Claude-API und Sprache nachgestellt |
| `tests/vergleich.py` | Texturen bytegleich, Slot-Zahlen, Inventar-Raster |
| `tools/uebersicht.js` | Übersichts-PNG aller Vorlagen |

```bash
node tests/funktionstest.js index.html test-ausgabe     # braucht Playwright
node tests/erweiterungen.js index.html test-ausgabe     # ohne Key, ohne Internet
python3 -I tests/vergleich.py index.html bedrock-samples
node tools/uebersicht.js index.html uebersicht.png
```

## Grenzen

- Verglichen wurde mit den Original-Layouts und -Texturen, nicht mit
  Bildschirmfotos aus dem laufenden Spiel.
- Die Schrift ist eine eigene Pixelschrift (das Paket enthält keine). Die
  Textlage in der Höhe ist angenommen.
- Dynamische Inhalte (Handelsangebote, Rezept- und Kreativliste,
  Werkzeugleisten, Rollbalken) sind nachgebaut, Listen teils leer oder mit
  Beispielen.
- 3D-Vorschauen (Reittier, Verzauberungsbuch, Rüstungsständer) fehlen, die
  Spielerfigur ist eine flache Vorderansicht.
- Nur das klassische Desktop-Layout, nicht das Pocket-Layout.
- Getestet in Headless-Chromium, nicht auf einem echten iPad oder in Safari.
- Claude-Chat nur gegen nachgestellte Antworten geprüft; Spracherkennung und
  -ausgabe nur mit einem Ersatz. Aus einer lokalen Datei kann ein Browser das
  Mikrofon verweigern, dann tippen oder diktieren (Tastatur-Mikrofon).
- Der Asset-Import wurde mit einem selbst gebauten Testpaket geprüft, nicht mit
  MoreMaces. Er braucht auf iPadOS mindestens Version 16.4.
- Scripte sind eine Simulation im Baukasten, kein Add-on-Code für das Spiel.

Texturen und Layouts: © Mojang AB, Minecraft-EULA. Kein offizielles
Minecraft-Produkt.
