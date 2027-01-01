# PackLab

Prüfstand für eigene Minecraft-Bedrock-Add-ons, Texture Packs und UI-Packs. Prüft ein Pack, lädt es in Mojangs offiziellem Server (originaler Content-Log) und macht 3D-Bilder und Filme: echte Welten, original bewegte Mobs, Ton, HUD an oder aus, klassisch, mit Vibrant Visuals oder mit einem Java-Shaderpack. Läuft ohne Grafikkarte: Gezeichnet wird mit WebGL 2 auf einem Software-Rasterizer (SwiftShader).

PackLab ist ein eigenständiges Werkzeug, kein Nachbau von Minecraft und kein Produkt von Mojang oder Microsoft. Offizielle Dateien werden bei der Einrichtung direkt von Mojang geladen, liegen in `~/.cache/packlab` und gehören nicht in dieses Repo.

## Einrichten

```bash
packlab/packlab setup --exe /pfad/zu/Minecraft.Windows.exe --accept-eula --shader
```

`--exe` ist freiwillig und liest nur Bezeichner (Komponenten, Molang-Abfragen) aus der eigenen Spieldatei. `--accept-eula` bestätigt die [Minecraft-EULA](https://www.minecraft.net/eula) und lädt den Server. `--shader` lädt den Java-Shader Complementary Reimagined von seinem Autor. Benötigt werden Python 3 mit `pillow`, `numpy` und `jsonschema`, Node, Playwright mit Chromium und ffmpeg, für Java-Shader zusätzlich Mesa: `apt-get install -y libegl1 libegl-mesa0 libgl1 && pip install PyOpenGL`.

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
| `film` | MP4 mit Ton, z. B. `--move orbit` oder `--scene drehbuch.json`. Alles dazu: [docs/film.md](docs/film.md) |
| `anim` | Animationen für Videos: Intro, Player-Kill, Übergänge, Kurzfilm. Als HTML-Seite, MP4 mit Ton oder durchsichtiges MOV. Ohne Szene: Liste. Alles dazu: [docs/anim.md](docs/anim.md) |
| `record` | Welt und Mobs im Original-Server aufnehmen, z. B. `--structure village --mob cow:4 --seconds 10 -o dorf.json` |
| `ui` | Bildschirme mit dem JSON-UI des Packs, siehe unten |
| `scenes` | Namen der automatisch erkannten Szenen |
| `web` | Oberfläche im Browser (nur lokal erreichbar) |

Eigene Szene (`--scene`): `{"objects": [{"structure": "ns:haus"}, {"entity": "ns:mob", "pos": [3, 1, 3], "yaw": 90, "state": "walk"}, {"block": "ns:lampe", "pos": [1, 0, 0], "states": {}}, {"item": "ns:stab"}]}`

Eigene Kamerafahrt (`--path`): `[{"t": 0, "pos": [8, 3, -8], "at": [0, 1, 0]}, {"t": 4, "pos": [-6, 5, -4], "at": [0, 1, 0], "fov": 40, "ease": "in_out_sine"}]`. Statt `at` geht `rot: [neigung, drehung]` wie bei `/camera`.

Weitere Angaben einer Szene: `"meadow": true` (Wiese mit Himmel, `"west"` und `"east"` schauen zum Sonnenuntergang und Sonnenaufgang), `"first_person": true` mit `"armor"` und `"held"` (Blick des Spielers mit eigener Spieler-Datei), `"time"`, `"biome"`, `"settings"`.

| Option von `shot` und `film` | Wirkung |
|---|---|
| `--subpack name` | ein Subpack des Packs |
| `--under fremd.mcpack` | Pack, das darunter liegt, mehrfach möglich. Es wird mitgezeichnet, aber nicht geprüft |
| `--setting ns:uhr=false` | Pack-Einstellung aus dem Manifest, sonst gilt deren `default` |
| `--time 0.25` | Tageszeit: 0 Mittag, 0.25 Sonnenuntergang, 0.5 Mitternacht, 0.75 Sonnenaufgang (wie in den Vibrant-Visuals-Dateien). `query.time_of_day` wird daraus umgerechnet, dort ist 0 Mitternacht |
| `--biome desert` | Licht, Himmel und Farben dieses Bioms |
| `--take dorf.json` | in dieser Aufnahme statt in einer leeren Szene |
| `--shader`, `--shader-profile HIGH`, `--shader-option NAME=1` | Java-Shaderpack: Complementary Reimagined, oder `--shader pack.zip` |
| `--hud`, `--no-hud`, `--hud hud.json` | HUD einblenden |
| `--sound`, `--no-sound` | Ton im Film |

Automatische Szenen gibt es auch für eine eigene Spieler-Datei (`ich-sicht`) und eigene Himmel (`himmel-tag`, `-abend`, `-nacht`, `-morgen`).

## UI-Packs (JSON-UI)

```bash
packlab/packlab ui MeinUI.mcpack -o ausgabe
```

Zeichnet alle Bildschirme, die das Pack ändert, über Mojangs echten UI-Dateien. `modifications`, Pfad-Schlüssel, `$screen_content`, `_global_variables`, Bindings, Zähl-Trick, Seiten-Umschalter und Skript-Kanäle im Titel werden ausgewertet. `test` macht das automatisch für Desktop und iPad.

| Option | Wirkung |
|---|---|
| `start hud inventar …` | nur diese Bildschirme, auch `namespace.element`. Alle Namen: `--list` (`*` = vom Pack geändert) |
| `--device desktop`, `ipad`, `handy` | Plattform und Bildgröße, mehrfach möglich |
| `--gui-modifier -2` | Regler „GUI-Größe“ im Spiel: 0, −1 oder −2. Denselben Wert nehmen wie auf dem eigenen Gerät |
| `--profile classic`, `pocket` | UI-Profil. Ohne Angabe Classic für Desktop und iPad, Pocket fürs Handy |
| `--hover b0`, `--pressed b0` | Zustand eines Elements: Name, Pfad-Ende oder `hotbar_items[0]` |
| `--toggle meine_gruppe=1` | Seite einer Schalter-Gruppe, oder `--toggle schaltername` |
| `--set 'title="nebel:Pegel 73 %"'` | ein Wert des Spielstands, ganze Datei mit `--state spielstand.json` |
| `--set 'before="nebel:Pegel 73 %"'` | was vorher angezeigt wurde. So bleibt ein Wert stehen, den das Pack mit `visibility_changed` festhält |
| `--under VDX.mcpack` | fremdes UI-Pack darunter, für Patches |
| `--vv`, `--daytime 0.24`, `--setting name=wert` | Welt hinter dem HUD: Vibrant Visuals, Tageszeit, Pack-Einstellung |
| `--gui-scale 3`, `--lang en_US`, `--at 0.5` | feste GUI-Größe, Sprache, Zeitpunkt für Animationen |
| `--scene welt.json`, `--background "#405060"` | was hinter dem Bildschirm steht. Vorgabe: Panorama bei Menüs, sonst eine kleine Wiese. Hinter dem HUD sieht man sie aus den Augen des Spielers, mit Arm oder gehaltenem Gegenstand |
| `--tree` | alle sichtbaren Elemente mit Pfad, Position und Text |

Spielstand: `gamemode, health, armor, hunger, air, xp, selected, hotbar, inventory, armor_items, offhand, container, title, subtitle, actionbar, before, toggles, chat, boss, scoreboard, effects, position, form, npc, pages, sign_text, offers, trades, furnace, brewing, globals, collections`. Item: `{"item": "minecraft:bow", "count": 1, "damage": 30}`. `"paper_doll": true` zeichnet die kleine Figur oben links. Ohne Angabe bleibt nur ihr Platz frei wie im Spiel, `false` entspricht der Einstellung „Figur ausblenden“. Unbekannte Bindings lassen sich mit `globals` und `collections` von Hand füllen.

### HUD mit Werten aus Skripten

Skripte schicken Daten über Titel, Untertitel, Aktionsleiste oder Scoreboard, eigene Fenster erkennt das Pack am Formular-Titel. So sieht man jeden Zustand:

```bash
packlab/packlab ui MeinHUD.mcpack hud --set 'title="nebelhud:073012Nebelhafen"' --set 'scoreboard={"title": "Ort", "rows": [["Runde: 2", 77]]}'
```

```bash
packlab/packlab ui MeinHUD.mcpack formular --set 'form={"title": "laden:Hafenladen", "body": "Was darf es sein?", "buttons": [{"text": "Brot", "icon": "textures/items/bread"}]}'
```

Ein Beispiel-Pack dafür baut `demo/make_hud_demo.py`.

In der Weboberfläche reagieren die Bildschirme auf Maus und Klick. Dort lassen sich auch Welten aufnehmen und Filme mit Look, HUD und Ton rendern.

Formulare von mehreren Spielern mit Maus, Touch und Controller bedienen lassen: [docs/uiplay.md](docs/uiplay.md). Formulare im echten Server von Bot-Spielern beantworten lassen (braucht Go): [docs/forms.md](docs/forms.md). Commands mit den Originalantworten und Welttypen: [docs/commands.md](docs/commands.md). Videos von Commands: [docs/video.md](docs/video.md), für die Java Edition: [docs/java.md](docs/java.md).

## Was exakt ist und was nicht

| Bereich | Stand |
|---|---|
| Content-Log | original, aus Mojangs Server. Meldungen, die nur der Client schreibt (Texturen, Partikel, UI), fehlen dort |
| Texturen, klassische Grafik | pixelgenau, durch Tests belegt |
| Geometrie, UV, Knochenrotation | gegen Mojangs Creator Tools verglichen |
| Vanilla-Blöcke in Bauwerken | Maße, Richtungen, Türhälften, Treppenecken und Verbindungen von Zäunen, Mauern und Scheiben sind im offiziellen Server gemessen (`tests/test_shapes.py`). Truhen, Betten, Schilder, Banner, Köpfe und das Buch auf dem Zaubertisch nutzen Mojangs Modell-Texturen |
| Animationen, Molang, Controller | nach Mojangs Dokumentation umgesetzt, nicht Bild für Bild mit dem Spiel verglichen |
| Größen und Skalierung | GUI-Größe, Sichtfeld, Arm, Gegenstand in der Hand, Figur, Chat und Punktetafel sind an echten Bildschirmfotos gemessen ([docs/groessen.md](docs/groessen.md)). Vom iPad und Handy lag kein Foto vor |
| Ich-Sicht | Arm, Block oder Item in der Hand und alles, was das Pack vor das Auge setzt. Gegenstände mit eigenem Hand-Modell (Attachable: Bogen, Schild, Dreizack …) fehlen, dann steht ein Hinweis dabei. Wippen und Zuschlagen gibt es bei aufgenommenen Spielern ([docs/film.md](docs/film.md)) |
| Himmel | Farben, Sonne, Mond, Wolken und eigene Himmelsbilder aus dem Pack. Die Größe von Sonne und Mond ist geschätzt, die Lage der einzelnen Sterne ist nicht die des Spiels |
| Vibrant Visuals | liest alle Dateien des Packs (Licht, Atmosphäre, Farben, Wasser, Schatten, Nebel, Himmelswürfel, PBR). Der Shader des Spiels ist nicht öffentlich, das Bild ist deshalb eine an Microsofts Doku-Bildern geeichte Näherung. Schatten sind bewusst etwas heller und Farben etwas kräftiger als auf diesen Bildern |
| Java-Shader | der Code des Shaderpacks läuft unverändert, Welt und Mobs kommen aus Bedrock |
| Filme, Mobs und Ton | siehe [docs/film.md](docs/film.md) |
| Animationen (`anim`) | Mojangs Texturen, Figuren, Töne und Schrift, frei animiert: Licht, Bewegungsunschärfe und Mimik sind Stilmittel, kein Spielbild |
| Waagerechte Richtung von Endstäben, Kerzenanordnung | aus Erfahrung, im Server nicht messbar |
| JSON-UI: Aufbau, Größen, Texturen | nach Mojangs UI-Dateien, bekannte Maße sind getestet (Inventar 176×166, Feld 18×18, Leiste 182×22) |
| JSON-UI: Daten | das Spiel ist nicht offen, den Spielstand liefert PackLab. Fehlt ein Wert, steht das dabei |
| JSON-UI: Rechnen | `Text - Text` entfernt, `'120,71,-340' - 0` ergibt die erste Zahl, ganze Zahlen teilen ohne Rest. Erschlossen aus Packs, die im Spiel laufen |
| JSON-UI: Schrift | Mojangs Schriftbilder aus der offiziellen Java-Ausgabe, sofern `setup` sie laden konnte (`piston-meta.mojang.com` und `piston-data.mojang.com` müssen erreichbar sein), sonst eine gleich breite Ersatzschrift. Bedrocks eigene Schriftdatei veröffentlicht Mojang nicht |
| Von der Engine gezeichnete UI-Teile | Items, Herzen, Rüstung, Hunger, Figur und Tooltip sind nachgebaut. Es fehlen: Weltkarte (`3d_structure_renderer`), offenes Buch im Zaubertisch-Fenster, Bannervorschau, Pferd und NPC als Figur |
| Bildschirme mit Ore UI | neue Spielversionen zeichnen einige Menüs nicht mehr mit JSON-UI, dort wirkt kein Pack |
| Partikel, kompilierte Shader (`.material.bin`) | werden nicht gezeichnet |

## Tests

```bash
python3 -m unittest discover -s packlab/tests
```

`test_shapes.py` startet den offiziellen Server und vergleicht 400 Blockzustände, ohne installierten Server wird er übersprungen. `test_ui.py` prüft den UI-Aufbau, `test_own_view.py` Ich-Sicht, gemessene Größen, Pack-Einstellungen und Himmel, `test_vv.py` Vibrant Visuals und Wetter, `test_film.py` Kamera, Mobs, HUD, Schnitte und Java-Shader, `test_sound.py` den Ton, `test_far.py` Fernsicht, Weltdateien, Sonne und Spieler. Die Tests bauen sich ihre Demo-Packs „Nebelwerk“ selbst (`demo/`). `test_anim.py` baut alle Animationsszenen, prüft Bilder, Texte, Ton und das durchsichtige MOV; `test_tour.py` prüft Fahrten durch erzeugte Welten.
