# Container-Baukasten

Offline-Editor für Minecraft-Container-Fenster im Vanilla-Stil: eine einzige
`index.html` mit 36 Vorlagen, Slots, Icons, Item-Silhouetten, Pixelschrift,
Rückgängig, JSON speichern/laden und PNG-Export. Maus, Tastatur und Touch.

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
| `tests/funktionstest.js` | Bedienung im Headless-Chromium (Desktop, 390 px, iPad) |
| `tests/vergleich.py` | Texturen bytegleich, Slot-Zahlen, Inventar-Raster |
| `tools/uebersicht.js` | Übersichts-PNG aller Vorlagen |

```bash
node tests/funktionstest.js index.html test-ausgabe     # braucht Playwright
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

Texturen und Layouts: © Mojang AB, Minecraft-EULA. Kein offizielles
Minecraft-Produkt.
