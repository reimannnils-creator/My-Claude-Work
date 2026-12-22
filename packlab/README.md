# PackLab

Prüfstand für eigene Minecraft-Bedrock-Add-ons, Texture Packs und UI-Packs. Prüft ein Pack, lädt es in Mojangs offiziellem Server (originaler Content-Log) und macht Bilder und Kamerafahrten. Läuft ohne Grafikkarte: Gezeichnet wird mit WebGL 2 auf einem Software-Rasterizer (SwiftShader).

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
| `ui` | Bildschirme mit dem JSON-UI des Packs, siehe unten |
| `scenes` | Namen der automatisch erkannten Szenen |
| `web` | Oberfläche im Browser (nur lokal erreichbar) |

Eigene Szene (`--scene`): `{"objects": [{"structure": "ns:haus"}, {"entity": "ns:mob", "pos": [3, 1, 3], "yaw": 90, "state": "walk"}, {"block": "ns:lampe", "pos": [1, 0, 0], "states": {}}, {"item": "ns:stab"}]}`

Eigene Kamerafahrt (`--path`): `[{"t": 0, "pos": [8, 3, -8], "at": [0, 1, 0]}, {"t": 4, "pos": [-6, 5, -4], "at": [0, 1, 0], "fov": 40, "ease": "in_out_sine"}]`. Statt `at` geht `rot: [neigung, drehung]` wie bei `/camera`.

## UI-Packs (JSON-UI)

```bash
packlab/packlab ui MeinUI.mcpack -o ausgabe
```

Zeichnet alle Bildschirme, die das Pack ändert, über Mojangs echten UI-Dateien. `modifications`, Pfad-Schlüssel, `$screen_content`, `_global_variables`, Bindings, Zähl-Trick, Seiten-Umschalter und Skript-Kanäle im Titel werden ausgewertet. `test` macht das automatisch für Desktop und iPad.

| Option | Wirkung |
|---|---|
| `start hud inventar …` | nur diese Bildschirme, auch `namespace.element`. Alle Namen: `--list` (`*` = vom Pack geändert) |
| `--device desktop`, `ipad`, `handy` | Plattform und Bildgröße, mehrfach möglich |
| `--hover b0`, `--pressed b0` | Zustand eines Elements: Name, Pfad-Ende oder `hotbar_items[0]` |
| `--toggle meine_gruppe=1` | Seite einer Schalter-Gruppe, oder `--toggle schaltername` |
| `--set 'title="nebel:Pegel 73 %"'` | ein Wert des Spielstands, ganze Datei mit `--state spielstand.json` |
| `--gui-scale 3`, `--lang en_US`, `--at 0.5` | GUI-Größe, Sprache, Zeitpunkt für Animationen |
| `--scene welt.json`, `--background "#405060"` | was hinter dem Bildschirm steht. Vorgabe: Panorama bei Menüs, sonst eine kleine Wiese |
| `--tree` | alle sichtbaren Elemente mit Pfad, Position und Text |

Spielstand: `gamemode, health, armor, hunger, air, xp, selected, hotbar, inventory, armor_items, offhand, container, title, subtitle, actionbar, chat, boss, scoreboard, effects, position, form, npc, pages, sign_text, offers, trades, furnace, brewing, globals, collections`. Item: `{"item": "minecraft:bow", "count": 1, "damage": 30}`. Unbekannte Bindings lassen sich mit `globals` und `collections` von Hand füllen.

In der Weboberfläche reagieren die Bildschirme auf Maus und Klick.

## Was exakt ist und was nicht

| Bereich | Stand |
|---|---|
| Content-Log | original, aus Mojangs Server. Meldungen, die nur der Client schreibt (Texturen, Partikel, UI), fehlen dort |
| Texturen, klassische Grafik | pixelgenau, durch Tests belegt |
| Geometrie, UV, Knochenrotation | gegen Mojangs Creator Tools verglichen |
| Vanilla-Blöcke in Bauwerken | Maße, Richtungen, Türhälften, Treppenecken und Verbindungen von Zäunen, Mauern und Scheiben sind im offiziellen Server gemessen (`tests/test_shapes.py`). Truhen, Betten, Schilder, Banner, Köpfe und das Buch auf dem Zaubertisch nutzen Mojangs Modell-Texturen |
| Animationen, Molang, Controller | nach Mojangs Dokumentation umgesetzt, nicht Bild für Bild mit dem Spiel verglichen |
| Vibrant Visuals | liest Licht-, Atmosphären-, Farb- und PBR-Dateien des Packs. Die Rechenformeln der Engine sind nicht öffentlich, Helligkeit und Farbstimmung sind deshalb eine Näherung |
| Waagerechte Richtung von Endstäben, Kerzenanordnung | aus Erfahrung, im Server nicht messbar |
| JSON-UI: Aufbau, Größen, Texturen | nach Mojangs UI-Dateien, bekannte Maße sind getestet (Inventar 176×166, Feld 18×18, Leiste 182×22) |
| JSON-UI: Daten | das Spiel ist nicht offen, den Spielstand liefert PackLab. Fehlt ein Wert, steht das dabei |
| JSON-UI: Schrift | Mojangs Schriftbilder aus der offiziellen Java-Ausgabe, sofern `setup` sie laden konnte (`piston-meta.mojang.com` und `piston-data.mojang.com` müssen erreichbar sein), sonst eine gleich breite Ersatzschrift. Bedrocks eigene Schriftdatei veröffentlicht Mojang nicht |
| Von der Engine gezeichnete UI-Teile | Items, Herzen, Rüstung, Hunger, Figur und Tooltip sind nachgebaut. Es fehlen: offenes Buch im Zaubertisch-Fenster, Bannervorschau, Pferd und NPC als Figur |
| Bildschirme mit Ore UI | neue Spielversionen zeichnen einige Menüs nicht mehr mit JSON-UI, dort wirkt kein Pack |
| Partikel, kompilierte Shader (`.material.bin`) | werden nicht gezeichnet |

## Tests

```bash
python3 -m unittest discover -s packlab/tests
```

`test_shapes.py` startet den offiziellen Server und vergleicht 400 Blockzustände, ohne installierten Server wird er übersprungen. `test_ui.py` prüft den UI-Aufbau. Die übrigen Tests bauen sich das Demo-Add-on „Nebelwerk“ selbst (`demo/make_demo.py`, `demo/make_ui_demo.py`).
