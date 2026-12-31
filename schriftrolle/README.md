# Schriftrolle 0.0.1 preview

Beschreibbare Schriftrolle für Minecraft Bedrock, mit optionalen Inventarfächern.
**Im echten Spiel ungetestet.** Geprüft wurde nur außerhalb des Spiels (siehe unten).

## Loslegen

1. `preview/index.html` doppelt antippen (läuft ohne Netz, auch mit Touch).
2. `dist/Schriftrolle 0.0.1 preview.mcaddon` öffnen und in der Welt **beide** Packs aktivieren. Keine Experimente nötig, ab Version 1.26.30.
3. Item holen: `/give @s schriftrolle:schriftrolle`
   Rezept (Werkbank): Stöcke in die vier Ecken, Papier oben Mitte, Mitte und unten Mitte.
4. Content-Log einschalten (Einstellungen → Creator) und Fehlerzeilen melden.

## Bedienung im Spiel

| Aktion | Ergebnis |
|---|---|
| Benutzen | Rolle öffnet sich: Überschrift, 10 Zeilen, Haken „Inventarfächer“, „Speichern“ |
| Schleichen + Benutzen | Rollenfach schwebt vor dir (nur mit Haken) |
| Fach antippen | 27 Fächer und dein Inventar im Rollen-Look |

## Inhalt

| Ordner | Inhalt |
|---|---|
| `texturen/item` | Item 16×16, Pack-Icon 256×256 |
| `texturen/rolle` | große Rolle 207×320, dazu oben, Mitte, unten |
| `texturen/ui` | Fächer, Knöpfe, Haken, Zeilen, Leiste, Zierlinie |
| `texturen/entity` | schwebendes Rollenfach |
| `texturen/animation` | 16 Einzelbilder, Flipbook-Streifen, 4×4-Sheet, GIF, Flipbook-JSON |
| `preview` | Offline-Vorschau |
| `addon` | Quellen von Behavior und Resource Pack |
| `tools` | Generatoren und Tests |
| `dist` | `.mcaddon` und Übersicht |

## Was im Spiel anders ist als in der Vorschau

- **Kein Tippen direkt aufs Blatt:** 10 einzelne Zeilen mit je höchstens 30 Zeichen. Gespeichert wird nur mit „Speichern“.
- **Keine Fächer im Schreibfenster:** Die Script-API kann keine echten Slots in ein Formular setzen. Deshalb eigener Fächer-Bildschirm.
- **Ausrollen einfacher:** Die Rolle wächst per Größen-Animation. Die Einzelbilder nutzt nur die Vorschau (ein UI-Flipbook läuft in Schleife).
- **Immer 27 Fächer** (die Vorschau hat 1 bis 3 Reihen).

## Grenzen und Risiken

- Kopierte Rollen teilen sich dieselben Fächer.
- Wird das Item zerstört, sind die Fächer-Inhalte verloren.
- `/kill` oder Entity-Aufräumer können das Fach samt Inhalt löschen. Das Fach parkt an der oberen Bauhöhe.
- Andere UI-Packs, die `server_form.json` oder `chest_screen.json` ändern, können stören.
- Unbestätigte Annahmen: Das Fach öffnet sich beim Antippen, die Oberfläche erkennt Titel und Namensschild, die Animation läuft. Öffnet sich beim Antippen das Schreibfenster, ein anderes Feld in die Hand nehmen.

## Geprüft

- Vorschau: 32 Browser-Prüfungen (Chromium: Desktop, iPad hoch und quer, Handy; Touch nachgestellt, Netz gesperrt). Kein echtes iPad, kein Safari.
- Skript: 11 Prüfungen gegen nachgebaute Script-API.
- API-Namen gegen die Metadaten aus `Mojang/bedrock-samples` 1.26.70.3.
- Oberfläche, Entity und Item: Bilder aus PackLab (eigener Nachbau, Ersatzschriften). Es zeigt nur die Einblendung, nicht die Größen-Animation.
- Pack-Prüfskripte: 0 Fehler, 4 Warnungen (eigene Property-Schlüssel, harmlos).
- Nicht geprüft: Content-Log eines echten Servers oder Spiels.

## Entscheidungen

- Große Rolle 207×320: Breite und Pixelmaß am Buch ausgerichtet (Buch 320×207, ein Texel je GUI-Pixel), hochkant gedreht.
- Schrift in Tintenbraun; in der Vorschau eigene Pixelschrift.
- Fächer als echter Behälter, damit Gegenstände nie kopiert oder neu gebaut werden.

## Neu bauen

```bash
python3 tools/gen_textures.py     # Texturen und Animation
python3 tools/build_preview.py    # preview/index.html
python3 tools/build_addon.py      # .mcaddon
node tools/test_preview.mjs       # Browser-Prüfungen (Playwright)
node tools/test_skript.mjs        # Skript-Prüfungen
```

Python braucht Pillow und fontTools. Es sind keine Mojang-Dateien enthalten; in der Übersicht sind Spieltexturen nur in den PackLab-Bildern zu sehen.
