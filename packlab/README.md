# PackLab

Prüfstand für eigene Minecraft-Bedrock-Add-ons und Texture Packs. Prüft ein Pack, lädt es in Mojangs offiziellem Server (originaler Content-Log) und macht Bilder und Kamerafahrten. Läuft ohne Grafikkarte: Gezeichnet wird mit WebGL 2 auf einem Software-Rasterizer (SwiftShader).

PackLab ist ein eigenständiges Werkzeug, kein Nachbau von Minecraft und kein Produkt von Mojang oder Microsoft. Offizielle Dateien werden bei der Einrichtung direkt von Mojang geladen, liegen in `~/.cache/packlab` und gehören nicht in dieses Repo.

## Einrichten

```bash
packlab/packlab setup --exe /pfad/zu/Minecraft.Windows.exe --accept-eula
```

`--exe` ist freiwillig und liest nur Bezeichner (Komponenten, Molang-Abfragen) aus der eigenen Spieldatei. `--accept-eula` bestätigt die [Minecraft-EULA](https://www.minecraft.net/eula) und lädt den Server. Benötigt werden Python 3 mit `pillow` und `jsonschema`, Node, Playwright mit Chromium und ffmpeg.

## Benutzen

```bash
packlab/packlab test MeinAddon.mcaddon -o ausgabe
```

| Befehl | Ergebnis |
|---|---|
| `test` | alles zusammen: Bilder, Prüfung, Server-Lauf, `bericht.html`, `content-log.txt` |
| `check` | nur Prüfung (`--json` für Skripte) |
| `server` | nur Original-Content-Log, z. B. mit `--command "summon mein:mob 0 5 0"` |
| `shot` | Bilder, z. B. `--only mob --state walk --at 0.5 --vv --time 0.25` |
| `film` | MP4, z. B. `--move orbit` oder `--path fahrt.json --seconds 8 --fps 60` |
| `scenes` | Namen der automatisch erkannten Szenen |
| `web` | Oberfläche im Browser (nur lokal erreichbar) |

Eigene Szene (`--scene`): `{"objects": [{"structure": "ns:haus"}, {"entity": "ns:mob", "pos": [3, 1, 3], "yaw": 90, "state": "walk"}, {"block": "ns:lampe", "pos": [1, 0, 0], "states": {}}, {"item": "ns:stab"}]}`

Eigene Kamerafahrt (`--path`): `[{"t": 0, "pos": [8, 3, -8], "at": [0, 1, 0]}, {"t": 4, "pos": [-6, 5, -4], "at": [0, 1, 0], "fov": 40, "ease": "in_out_sine"}]`. Statt `at` geht `rot: [neigung, drehung]` wie bei `/camera`.

## Was exakt ist und was nicht

| Bereich | Stand |
|---|---|
| Content-Log | original, aus Mojangs Server. Meldungen, die nur der Client schreibt (Texturen, Partikel, UI), fehlen dort |
| Texturen, klassische Grafik | pixelgenau, durch Tests belegt |
| Geometrie, UV, Knochenrotation | gegen Mojangs Creator Tools verglichen |
| Vanilla-Blöcke in Bauwerken | Maße, Richtungen, Türhälften, Treppenecken und Verbindungen von Zäunen, Mauern und Scheiben sind im offiziellen Server gemessen (`tests/test_shapes.py`). Truhen, Betten, Schilder, Banner, Köpfe und wenige andere haben die richtige Größe, aber nur eine angenäherte Textur und werden gemeldet |
| Animationen, Molang, Controller | nach Mojangs Dokumentation umgesetzt, nicht Bild für Bild mit dem Spiel verglichen |
| Vibrant Visuals | liest Licht-, Atmosphären-, Farb- und PBR-Dateien des Packs. Die Rechenformeln der Engine sind nicht öffentlich, Helligkeit und Farbstimmung sind deshalb eine Näherung |
| Waagerechte Richtung von Endstäben, Kerzenanordnung | aus Erfahrung, im Server nicht messbar |
| Partikel, kompilierte Shader (`.material.bin`), JSON-UI | werden nicht gezeichnet |

## Tests

```bash
python3 -m unittest discover -s packlab/tests
```

`test_shapes.py` startet den offiziellen Server und vergleicht 400 Blockzustände, ohne installierten Server wird er übersprungen. Die übrigen Tests bauen sich das Demo-Add-on „Nebelwerk“ selbst (`demo/make_demo.py`).
