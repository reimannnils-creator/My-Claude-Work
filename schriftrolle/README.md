# Schriftrolle 0.0.6 preview

Beschreibbare Schriftrolle für Minecraft Bedrock, mit einzeln setzbaren Inventarfächern.
**Im echten Spiel ungetestet.** Geprüft wurde nur außerhalb des Spiels (siehe unten).

## Neu in 0.0.6

1. Item-Textur ist die vorgegebene PNG (`tools/item_vorlage.png`), Byte für Byte übernommen.
2. Pack-Icons und Item-Vorschau zeigen sie.
3. Kein Rot mehr: Band, Siegel, Haken und gedrücktes Schließen-X sind holzbraun.

Große Vorschau: `texturen/item/schriftrolle_vorschau.png`.

## Loslegen

1. `preview/index.html` doppelt antippen (läuft ohne Netz, auch mit Touch).
2. Fächer ausräumen und das alte Pack entfernen.
3. `dist/Schriftrolle 0.0.6 preview.mcaddon` öffnen, **beide** Packs aktivieren. Keine Experimente, ab Version 1.26.30.
4. `/give @s schriftrolle:schriftrolle` (Rezept: Stöcke in die vier Ecken, Papier in der Mittelspalte).
5. Content-Log einschalten (Einstellungen → Creator) und Fehlerzeilen melden.

## Vorschau

| Aktion | Ergebnis |
|---|---|
| aufs Blatt tippen | schreiben |
| „Fächer setzen“, dann tippen | neues Fach an dieser Stelle |
| Fach ziehen | verschieben |
| Fach antippen | entfernen, Inhalt geht zurück ins Inventar |
| „Einrasten“ | Fächer am 18er-Raster ausrichten |
| „Fertig“, dann Gegenstand antippen oder ziehen | in die Fächer legen |

Die Zahl der Fächer ist nur durch den Platz auf dem Blatt begrenzt. Text und Fächer überlappen nie.

## Im Spiel

| Aktion | Ergebnis |
|---|---|
| Benutzen | schreiben: Überschrift, 10 Zeilen, „Speichern“ |
| Haken „Fächer setzen“ und speichern | Setz-Bildschirm |
| Schleichen + Benutzen, noch ohne Fächer | Setz-Bildschirm |
| Schleichen + Benutzen, mit Fächern | Rollenfach schwebt vor dir, antippen |
| im Setz-Bildschirm Platz antippen | genau ein Fach setzen oder entfernen |

Belegte Fächer (goldener Rand) lassen sich erst nach dem Ausräumen entfernen.

## Grenzen im Spiel

- **54 Plätze im festen Raster 9 × 6** (wie eine Doppeltruhe), nicht pixelgenau wie in der Vorschau.
- **Text und Fächer sind zwei Bildschirme.** Die Script-API kann keine echten Slots in ein Formular setzen.
- Jeder Tipp im Setz-Bildschirm schließt und öffnet das Formular neu (kurzes Flackern möglich).
- Nicht gesetzte Plätze sind mit unsichtbaren Platzhaltern („Gesperrter Platz“) belegt. Stört ein anderes UI-Pack, werden sie sichtbar.
- Schreiben nur in 10 Zeilen mit je 30 Zeichen, gespeichert erst mit „Speichern“. Ohne Linien sieht man die Zeilen erst beim Antippen.
- Die Rolle wächst per Größen-Animation; die 16 Einzelbilder nutzt nur die Vorschau.
- Der Fächer-Bildschirm ist 256 GUI-Pixel hoch; auf kleinen Displays mit großer GUI kann er abgeschnitten sein.
- Kopierte Rollen teilen sich die Fächer. Passt die Aufteilung nicht, fallen Gegenstände zu dir zurück.
- Item zerstört oder `/kill` aufs Fach: Inhalt kann verloren sein.

**Unbestätigte Annahmen (größtes Risiko):** Das Fach mit 54 Slots öffnet sich beim Antippen, und das Resource Pack bekommt den vollen Namen des Fachs (bis rund 340 Zeichen) als Behälter-Titel. Daraus liest es, welche Plätze es zeigt.

## Geprüft

- Vorschau: 56 Browser-Prüfungen (Chromium: Desktop, iPad hoch und quer, Handy; Touch nachgestellt, Netz gesperrt). Kein echtes iPad, kein Safari.
- Skript: 15 Prüfungen gegen eine nachgebaute Script-API.
- API-Namen gegen die Metadaten aus `Mojang/bedrock-samples` 1.26.70.3.
- Oberfläche, Entity und Item: Bilder aus PackLab (eigener Nachbau, Ersatzschriften). Normale Truhen und fremde Formulare bleiben dort unverändert.
- Pack-Prüfskripte: 0 Fehler, 5 Warnungen (eigene Property-Schlüssel, harmlos).
- Nicht geprüft: echtes Spiel, Content-Log, die Größen-Animation.

## Neu bauen

```bash
python3 tools/gen_textures.py     # Texturen und Animation
python3 tools/gen_ui.py           # die 54 Plätze (addon/RP/ui/raster.json)
python3 tools/build_preview.py    # preview/index.html
python3 tools/build_addon.py      # .mcaddon
node tools/test_preview.mjs       # Browser-Prüfungen (Playwright)
node tools/test_skript.mjs        # Skript-Prüfungen
```

Python braucht Pillow und fontTools. Es sind keine Mojang-Dateien enthalten; Spieltexturen sind nur in den PackLab-Bildern der Übersicht zu sehen.
