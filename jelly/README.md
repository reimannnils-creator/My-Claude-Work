# Jelly – die grüne Qualle

Jelly ersetzt Clawd in allen Animationen aus `research/clawd-official`.
Bewegung, Timing (80/90 ms pro Frame), Loop-Verhalten, Requisiten und
Hintergründe sind 1:1 übernommen, nur die Figur ist neu.

## Wie aus Clawd Jelly wird

Die Umwandlung arbeitet Frame für Frame auf dem echten Kunstpixel-Raster der
Originale (Core: 50 px, Persona: 21,6 px, Micro: 16 px; Versatz pro Datei
automatisch erkannt):

1. **Kuppel:** Die oberen Kopfecken werden abgerundet.
2. **Tentakel:** Der Unterkörper wird zwischen den Beinen ausgeschnitten, die
   Beine werden so zu langen Tentakeln. Der breite Arm-Streifen wird zum Schirm.
3. **Schirmsaum:** Die Unterseite des Schirms bekommt einen dunkelgrünen Saum.
4. **Glanzpunkt:** Ein heller Lichtreflex oben links auf der Kuppel.
5. **Farbe:** Körper grün, Clawds Schattierung wird dunkelgrün, Augen bleiben.

Antialiasing in den Sport-GIFs (Basketball, Skateboard, Soccer) bleibt weich,
weil die Helligkeit jedes Pixels relativ zum Körperton erhalten wird.

## Palette

| Rolle | Farbe |
|---|---|
| Körper | `#96CE40` (150, 206, 64) |
| Schatten / Schirmsaum | `#5C9422` (92, 148, 34) |
| Glanzpunkt | `#E8F8B0` (232, 248, 176) |
| Augen | unverändert (`#000000`, Micro: `#2A1F1B`) |

## Dateien

Hinweis: Beim Speichern werden direkt aufeinanderfolgende, identische Frames
zu einem Frame mit addierter Dauer zusammengefasst (z. B. Basketball 56 → 47
GIF-Frames). Ablauf und Gesamtdauer sind exakt gleich wie im Original.

| Jelly | Original | Frames (Original) |
|---|---|---|
| `Jelly-Basketball.gif` | `Clawd-Basketball.gif` | 56 |
| `Jelly-Cloud-once.gif` | `Clawd-Cloud-once.gif` | 62 (spielt einmal) |
| `Jelly-Cloud-still.png` | `Clawd-Cloud-still.png` | 1 |
| `Jelly-CrabWalking.gif` | `Clawd-CrabWalking.gif` | 20 |
| `Jelly-Dancing.gif` | `Clawd-Dancing.gif` | 40 |
| `Jelly-Jumping.gif` | `Clawd-Jumping.gif` | 21 |
| `Jelly-JumpingHappy.gif` | `Clawd-JumpingHappy.gif` | 21 |
| `Jelly-Lurking.gif` | `Clawd-Lurking.gif` | 67 |
| `Jelly-Magnifier.gif` | `Clawd-Magnifier.gif` | 113 |
| `Jelly-Micro-Painter.gif` | `Clawd-Micro-Painter.gif` | 2 |
| `Jelly-Pointing.gif` | `Clawd-Pointing.gif` | 43 |
| `Jelly-RacingCar.gif` | `Clawd-RacingCar.gif` | 48 |
| `Jelly-Sailing-Loop.gif` | `7bbe5052.gif` | 11 |
| `Jelly-Sailing.gif` | `ac0fa108.gif` | 68 |
| `Jelly-Skateboard.gif` | `Clawd-Skateboard.gif` | 74 |
| `Jelly-Soccer.gif` | `Clawd-Soccer.gif` | 61 |
| `Jelly-Still.png` | `Clawd-Still.png` | 1 |
| `Jelly-Trumpet.gif` | `Clawd-Trumpet.gif` | 81 |
| `Jelly-Walking.gif` | `Clawd-Walking.gif` | 28 |
| `Jelly-Waving.gif` | `Clawd-Waving.gif` | 17 |

`jelly-alle.zip` enthält alle 20 Dateien.
`vorschau/jelly-viewer.html` ist eine eigenständige Ansicht (ohne Internet) mit
Einzel-Download, Auswahl und ZIP-Export.
`vorschau/` enthält außerdem 4K-Übersichten (3840×2160) mit je 4 Frames pro Animation.

Nicht enthalten: die beiden Lottie-Dateien (`Clawd-Laptop`, `Clawd-Soccer`),
da es hier nur um die GIFs geht. Soccer gibt es als GIF.

## Neu erzeugen

Benötigt Python 3 mit Pillow und numpy:

```bash
python3 jelly/tools/build_all.py research/clawd-official jelly
```

Das Skript lädt jede erzeugte GIF anschließend neu und vergleicht sie
pixelgenau mit den berechneten Frames sowie Gesamtdauer und Loop-Einstellung.
