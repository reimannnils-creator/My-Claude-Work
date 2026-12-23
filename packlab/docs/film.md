# Filme und 3D-Bilder

Ein Drehbuch ist eine JSON-Datei. `shot` macht daraus ein Bild, `film` ein MP4 mit Ton. Dieselben Angaben gelten für alle drei Looks.

```bash
packlab/packlab film MeinAddon.mcaddon --scene drehbuch.json -o ausgabe
```

## Beispiel

```json
{
  "world": {"structure": "village", "mobs": [{"type": "cow", "count": 3}, {"type": "mein:mob"}]},
  "time": [{"t": 0, "time": 0.17}, {"t": 4, "time": 0.22}],
  "size": "1280x720", "fps": 30,
  "sounds": [{"t": 0.3, "sound": "mob.cow.say", "at": "cow"}],
  "shots": [
    {"seconds": 4, "look": "vv", "camera": {"yaw": [20, 60], "pitch": 14, "distance": [0.9, 0.6]}},
    {"seconds": 3, "camera": {"move": "follow", "target": "cow"}, "hud": {"state": {"health": 9}}},
    {"seconds": 3, "shader": {"profile": "HIGH"}, "camera": {"path": [
      {"t": 0, "pos": [-8, "+3", -8], "at": "cow"}, {"t": 3, "pos": [4, "+4", -9], "at": "cow"}]}}
  ]
}
```

Die Aufnahme läuft über die Schnitte weiter. Beginnt eine Einstellung woanders oder in einer anderen Aufnahme (`"take"` je Einstellung), bekommt sie `"from": sekunde`. `time` und `path` zählen in jeder Einstellung ab 0.

## Was zu sehen ist

| Angabe | Inhalt |
|---|---|
| `world` | Mojangs Server erzeugt echtes Gelände, die Mobs bewegt die originale KI. `structure`, `biome`, `at: [x, z]` oder `flat: true`, dazu `seed`, `size` (Vorgabe 112 × 112), `mobs`, `commands`, `cues: [{"t": 2.5, "command": "…"}]`. Gleiche Wünsche nutzen die vorhandene Aufnahme |
| `take` | Aufnahme aus `packlab record … -o dorf.json` |
| `objects` | eigene Szene aus `block`, `entity`, `item`, `structure`. `"repeat": [9, 1, 9]` legt eine Fläche |

Das Add-on ist bei `world` und `record` im Server geladen: Eigene Mobs, Blöcke, Skripte und Features laufen dort wie im Spiel. `spawn`-Regeln und Features greifen nur, wenn das Gelände neu erzeugt wird, was hier immer der Fall ist.

| Angabe | Wirkung |
|---|---|
| `time` | 0 Mittag, 0.25 Sonnenuntergang, 0.5 Mitternacht, 0.75 Sonnenaufgang. Zahl oder `[{"t": 0, "time": 0.1}, …]` |
| `weather` | `clear`, `rain`, `thunder`. In kalten Biomen fällt Schnee |
| `biome` | Himmel, Nebel, Gras- und Wasserfarbe. Bei Aufnahmen kommt es aus der Welt |
| `clouds` | `true` oder `false`. Vorgabe: an bei Aufnahmen |
| `fog` | Sichtweite in Blöcken, `false` schaltet den Nebel ab |
| `settings` | Pack-Einstellungen aus dem Manifest |

## Look

| `look` | Bild |
|---|---|
| `classic` | normale Grafik von Bedrock |
| `vv` | Vibrant Visuals mit allen Dateien des Packs: `lighting`, `local_lighting`, `atmospherics`, `color_grading`, `water`, `shadows`, `cubemaps`, `fogs`, `pbr/global.json`, Texture Sets |
| `shader` | ein Java-Shaderpack (OptiFine/Iris-Format), unverändert ausgeführt. Ohne `pack` ist es Complementary Reimagined |

`"shader": {"pack": "name.zip", "profile": "ULTRA", "options": {"SHADOW_QUALITY": 3}}`. Complementary Reimagined kennt `POTATO`, `VERYLOW`, `LOW`, `MEDIUM`, `HIGH`, `VERYHIGH`, `ULTRA`, `COMPLEMENTARY`. Laden: `packlab setup --shader`.

Complementary Reimagined stammt von Complementary Development. Die Lizenz erlaubt das Benutzen und Zeigen, nicht das Weitergeben. Der Shader bleibt deshalb im Cache. In Videos bitte nennen.

## Kamera

| Angabe | Bewegung |
|---|---|
| `"move"` | `orbit` Rundflug, `push` heran, `rise` aufsteigen, `flyby` vorbei, `follow` einem Mob nach (`"target": "cow"`) |
| `"yaw": [20, 80]` | schwenkt von – bis. Geht auch mit `pitch` und `distance` (1 = ganze Szene im Bild) |
| `"path"` | eigene Punkte `{t, pos, at, fov, ease}`. `rot: [neigung, drehung]` statt `at` wie bei `/camera` |
| `"pos"`, `"at"`, `"fov"` | feste Kamera |

- `pos` zählt bei Aufnahmen ab der Mitte. `"+3"` als Höhe heißt drei Blöcke über dem Boden.
- `at` und `target` nehmen auch einen Mob, z. B. `"cow"`.
- `yaw` ist die Seite, von der die Kamera schaut: 0 Norden, 90 Osten, 180 Süden.
- Bei Rundflug, Heranfahren, Aufsteigen und Schwenk hebt sich die Kamera von selbst über Bäume und Dächer.
- `"first_person": true` zeigt die Sicht des Spielers mit Arm und Rüstung des Packs und läuft mit der Kamera mit, z. B. entlang eines `path` in Augenhöhe (`"+1.62"`). Dazu `"held": "diamond_sword"` und `"armor": [{"item": "minecraft:diamond_helmet", "damage": 60}, …]`.
- `yaw` eines Mobs in `objects`: 0 schaut nach Norden, 90 nach Osten.

## HUD

`"hud": false` (Vorgabe), `true` oder genauer:

```json
{"platform": "ipad", "scale": 3, "state": {"health": 9, "selected": 2}, "position": true,
 "keys": [{"t": 2, "health": 5, "title": "Nebelhafen"}, {"t": 4, "off": true}, {"t": 5, "off": false, "screen": "inventar"}]}
```

`keys` ändert den Spielstand oder schaltet das HUD mitten im Film. HUD-Packs wirken wie bei `packlab ui`. `"position": true` setzt die Koordinaten der Kamera ein. `"state": {"toggles": {"gruppe": 1}}` schaltet Reiter und Schalter des Packs. Live-Fenster mit `3d_structure_renderer` zeichnet nur das Spiel selbst, sie bleiben leer.

## Ton

Bei Aufnahmen an, sonst nur mit `sounds`. Es klingen: Rufe, Schritte, Treffer, Tod und Angriff der Mobs, Pfeile, Explosionen, Regen, Gewitter und die Umgebung des Bioms, dazu `sound_effects` aus eigenen Animationen und Controllern. Eigene `sounds.json` und `sound_definitions.json` gelten wie im Spiel. Links, rechts und Entfernung folgen der Kamera.

- `"sound": {"reach": 2, "volume": 0.8}`: Im Spiel hört man Tiere nur 16 Blöcke weit. `reach` vergrößert das für Kameras in der Ferne.
- `"sounds": [{"t": 1, "sound": "mein.ton", "at": "cow", "volume": 1, "pitch": 1}]`, `at` auch als Ort oder ohne (dann überall gleich laut).
- `"music": "mein.stueck"`. Mojangs Musik liegt nicht in den offiziellen Beispieldateien.

## Dauer

Auf 4 Kernen ohne Grafikkarte, je Bild in 1280 × 720:

| Look | Zeit |
|---|---|
| `classic` | etwa 0,4 s |
| `vv` | etwa 1,8 s |
| `shader` | etwa 0,3 s mit `HIGH`, dazu einmal 10 bis 40 s zum Übersetzen des Shaders |

Erst mit `--size 640x360 --fps 10` ansehen, dann groß rendern.

## Wie genau ist das?

| Teil | Stand |
|---|---|
| Gelände, Wege, Kopf- und Körperdrehung der Mobs | Original, Tick für Tick aus Mojangs Server |
| Beine, Flügel, Ohren | Mojangs Animationsdateien, nach der Dokumentation gerechnet |
| Sounddateien und Regeln, wann etwas klingt | Mojangs Dateien. Die Lautstärke im Raum ist nachgebaut und nicht mit dem Spiel verglichen |
| Klassischer Look | Gras, Himmel und Nacht weichen höchstens um eine von 255 Stufen von Microsofts Bildschirmfotos ab |
| Complementary Reimagined | sein eigener, unveränderter Code. Welt und Mobs kommen aus Bedrock, deshalb sehen Bedrock-Modelle auch so aus |
| Vibrant Visuals | Näherung. Mojang veröffentlicht den Shader nicht. Dateien und Werte sind echt, Helligkeit und Farben an Microsofts Doku-Bildern geeicht, Schatten bewusst etwas heller. Nether, Ende und die Reihenfolge der sechs Himmelsbilder ließen sich nicht vergleichen, Spiegelungen gibt es nur auf Wasser |
| Fehlt | Partikel, Blöcke, die sich während der Aufnahme ändern (Türen, Krater), Bettfarben und Schildtexte in Aufnahmen, der gehaltene Gegenstand im Shader-Look, `.material.bin` |
