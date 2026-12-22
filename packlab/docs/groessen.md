# Größen und Skalierung

Die Werte stehen in keiner offenen Datei des Spiels. Sie sind an echten Bildschirmfotos aus Microsofts Dokumentation für Ersteller ([learn.microsoft.com/minecraft/creator](https://learn.microsoft.com/minecraft/creator/)) gemessen. Die Fotos selbst liegen nicht im Repo.

„Einheit“ heißt hier ein UI-Pixel, wie ihn die JSON-Dateien benutzen.

## GUI-Größe

Ganze Zahl, die größte, bei der mindestens 376 × 250 Einheiten auf den Bildschirm passen:

```
größe = max(1, min(breite / 376, höhe / 250) abgerundet + regler)
```

`regler` ist die Einstellung „GUI-Größe“ im Spiel: 0 (Vorgabe), −1 oder −2. Bei zu kleinem Wert bleibt es bei 1.

| Fenster | Größe | Einheiten |
|---|---|---|
| 1280 × 720 | 2 | 640 × 360 |
| 1486 × 1091 | 3 | 495 × 364 |
| 1504 × 1131 | 4 | 376 × 283 |
| 1920 × 1080 | 4 | 480 × 270 |
| 2560 × 1440 | 5 | 512 × 288 |
| iPad 2360 × 1640 | 6, mit Regler −2: 4 | 393 × 273, mit Regler −2: 590 × 410 |

Bestimmt an 51 Fotos. Sie lassen für die Breite 372 bis 376 zu, für die Höhe 241 bis 252. Vom iPad oder Handy war kein Foto dabei, dort gilt dieselbe Formel ohne Gegenprobe.

## UI-Profil

`Classic` zeigt die Bildschirme des Desktops, `Pocket` die für kleine Geräte. Bedienung per Touch ist davon unabhängig. PackLab nimmt für Desktop und iPad `Classic`, fürs Handy `Pocket`.

## Blick des Spielers

| Was | Wert | Abweichung vom Foto |
|---|---|---|
| Senkrechtes Sichtfeld im Stehen | 66° | höchstens 0,6 Pixel |
| Senkrechtes Sichtfeld beim Fliegen | 72,6° (66 × 1,1) | höchstens 2,1 Pixel |
| Augenhöhe | 1,62 Blöcke | 1,61 bis 1,63 gemessen |
| Arm und Gegenstand in der Hand | eigenes Sichtfeld von 70°, fest am Blick | Arm 3 Pixel bei 1000 Pixel Höhe |
| Block in der Hand | Mitte (0,56, −0,52, −0,72), Drehung 45°, Größe 0,4 | höchstens 0,8 Pixel |
| Flacher Gegenstand in der Hand | Mitte der sichtbaren Seite (0,538, −0,295, −0,612), Drehung −84,55° um die Hochachse und 24,69° in der Ebene, Größe 0,68 | höchstens 2,5 Pixel am Apfel |

Barren, Redstone-Fackel und Diamantschwert haben auf anderen Fotos dieselbe Haltung und Größe wie der Apfel. Ihre Lage weicht um bis zu 2 % der Bildhöhe ab, vermutlich weil die Hand beim Bewegen nachschwingt. Die helle Vorderseite hat bei Tageslicht 0,79 der Texturhelligkeit, die sichtbare Kante 0,95. Im Spiel ändert sich das mit Licht und Blickrichtung.

## HUD

| Was | Wert |
|---|---|
| Figur oben links | 15 Einheiten pro Block, Füße 43 unter dem oberen Rand, 23° nach rechts gedreht |
| Chat | beginnt 50 unter dem oberen Rand, auch wenn gerade keine Figur zu sehen ist, 11 pro Zeile, Hintergrund 0,7 deckend |
| Abstand `line_padding` | zählt für jede Zeile, je zur Hälfte darüber und darunter |
| Positionsanzeige | Hintergrund 0,6 deckend |
| Punktetafel | Titel und Zeilen je 0,3 deckend, der Titel liegt doppelt |
| Aktionsleiste | mehrzeiliger Text beginnt links, wenn das Element keine Breite hat |
| Rollbalken | verschwindet samt seinem Platz, wenn alles hineinpasst |

Vergleich mit gleichem Fenster und gleichem Text: Bei der Punktetafel stimmt jeder Textpixel, beim Chat weichen 45 von 17 960 ab. Truhe, Formular, Leiste, Herzen und Hunger haben dieselben Maße.

Bekannte Reste: Zwischen Chat-Nachrichten zeigt das Spiel eine 1 Pixel dünne dunkle Linie. Die Figur neigt im Spiel den Kopf mit dem Blick und hält den Gegenstand in der Hand.
