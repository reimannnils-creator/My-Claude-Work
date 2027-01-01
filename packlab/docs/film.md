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
| `world` | Mojangs Server erzeugt echtes Gelände, die Mobs bewegt die originale KI. `structure`, `biome`, `at: [x, z]` oder `flat: true`, `type` (siehe [commands.md](commands.md)), dazu `seed`, `size` (Vorgabe 112 × 112), `mobs`, `commands`, `cues: [{"t": 2.5, "command": "…"}]`. Gleiche Wünsche nutzen die vorhandene Aufnahme |
| `take` | Aufnahme aus `packlab record … -o dorf.json` |
| `objects` | eigene Szene aus `block`, `entity`, `item`, `structure`. `"repeat": [9, 1, 9]` legt eine Fläche |

Das Add-on ist bei `world` und `record` im Server geladen: Eigene Mobs, Blöcke, Skripte und Features laufen dort wie im Spiel. `spawn`-Regeln und Features greifen nur, wenn das Gelände neu erzeugt wird, was hier immer der Fall ist.

| Angabe | Wirkung |
|---|---|
| `time` | 0 Mittag, 0.25 Sonnenuntergang, 0.5 Mitternacht, 0.75 Sonnenaufgang. Zahlen über 1 sind Ticks wie bei `/time set`. Von diesem Stand an wandert die Sonne im Tempo des Spiels (ein Tag dauert 20 Minuten). `[{"t": 0, "time": 0.1}, …]` macht einen Zeitraffer, `"daylight": false` hält die Sonne an |
| `far` | Sichtweite in Chunks, bis 96: echtes Gelände rund um die Aufnahme, siehe unten |
| `weather` | `clear`, `rain`, `thunder`. In kalten Biomen fällt Schnee |
| `biome` | Himmel, Nebel, Gras- und Wasserfarbe. Bei Aufnahmen kommt es aus der Welt. `[{"t": 0, "biome": "desert"}, {"t": 2, "biome": "mesa"}]` geht unterwegs weich über. Nether-Biome und `the_end` bringen ihr eigenes Licht mit |
| `cave` | 0 im Freien bis 1 tief im Berg, auch als `[{"t": 0, "v": 0}, {"t": 2, "v": 1}]`: kein Himmelslicht, dunkle Luft in der Ferne. `vision` hellt dabei das Auge auf wie eine schwache Nachtsicht |
| `veil` | `[{"t": 3, "kind": "nether", "a": 0}, {"t": 4, "kind": "nether", "a": 1}]` legt das Bild des Nether-Portals (`"end"`: des Endportals) über alles, für den Wechsel der Welt ohne Schnitt |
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
| `"player"` | Sicht eines aufgenommenen Spielers (bei mehreren mit `"of": "Name"`): `first`, `third` von hinten, `front` von vorn. `distance` (Vorgabe 4), `"bob": false` schaltet das Wippen ab, `"widen": false` das weitere Sichtfeld beim Sprinten |

- `pos` zählt bei Aufnahmen ab der Mitte. `"+3"` als Höhe heißt drei Blöcke über dem Boden.
- `at` und `target` nehmen auch einen Mob, z. B. `"cow"`.
- `yaw` ist die Seite, von der die Kamera schaut: 0 Norden, 90 Osten, 180 Süden.
- Bei Rundflug, Heranfahren, Aufsteigen und Schwenk hebt sich die Kamera von selbst über Bäume und Dächer.
- `"first_person": true` zeigt die Sicht des Spielers mit Arm und Rüstung des Packs und läuft mit der Kamera mit, z. B. entlang eines `path` in Augenhöhe (`"+1.62"`). Dazu `"held": "diamond_sword"` und `"armor": [{"item": "minecraft:diamond_helmet", "damage": 60}, …]`.
- `yaw` eines Mobs in `objects`: 0 schaut nach Norden, 90 nach Osten.

## Spieler

Ein echter Spieler läuft durch die Welt. Laufen, Sprinten, Springen und Fallen rechnet Mojangs Server, gemessen sind 4,32 und 5,61 Blöcke in der Sekunde wie im Spiel.

```json
"world": {"structure": "village", "player": {"at": [-11, 34], "yaw": 180, "held": "iron_sword", "way": [
  {"wait": 0.5}, [-11, 7], {"to": [3, -6], "sprint": true}, {"to": [8, -10], "sprint": true, "jump": true},
  {"look": "cow"}, {"swing": true}, {"wait": 1}]}},
"camera": {"player": "first"}
```

- `at` und `way` zählen ab der Mitte der Welt. Um Hindernisse findet der Spieler selbst herum.
- Schritte in `way`: `[x, z]` oder `{"to": [x, z]}` mit `sprint` und `jump`, dazu `wait`, `jump`, `swing` (zuschlagen), `sneak`, `look` (`[x, y, z]`, `[drehung, neigung]` oder ein Mob) und `held`.
- Wippen der Sicht, Hand und Beine folgen Mojangs Animationsdateien und dem Spiel. In der Ich-Sicht zeigt PackLab, was der Spieler in der Aufnahme hält.

## Mehrere Spieler

Bis zu einigen simulierten Spielern laufen gleichzeitig in einem Server, so lassen sich Add-ons für mehrere prüfen. In der Welt steht dann statt `player` eine Liste `players`, jeder mit eigenem `name`:

```json
"world": {"flat": true, "players": [
  {"name": "Alex", "at": [-4, 0], "way": [{"chat": "hallo"}, {"to": [2, 0]}, {"attack": "Bob"}, {"command": "tag @s add fertig"}]},
  {"name": "Bob", "at": [4, 0], "yaw": 90, "way": [{"look": "Alex"}, {"wait": 1}, {"jump": true}]}]},
"camera": {"player": "third", "of": "Bob"}
```

- Namen: 1 bis 16 Zeichen, alle verschieden.
- Zusätzliche Schritte in `way`: `command` (läuft als dieser Spieler), `chat`, `attack` (Spielername oder Mob-Art), `use` (Gegenstand in der Hand benutzen).
- `attack`, `chat`, `hurt` und `die` stehen mit Zeit und Spieler in den `events` der Aufnahme. Der Content-Log des Servers steht in `entries`.
- Ohne Film: `packlab record MeinAddon.mcaddon --flat --players spieler.json -o test.json` (die Datei enthält die Liste).
- Alle Spieler tragen die normale Steve-Haut und haben keine Namensschilder. Zum Unterscheiden `held` je Spieler setzen. `armor` kommt in die Aufnahme und gilt im Spiel, sichtbar ist es bisher nur in der Ich-Sicht.
- Es sind Mojangs Testspieler (GameTest), keine echten Clients: Menüs und Formulare eines Add-ons beantwortet niemand, und Skripte sehen sie nicht bei jeder Gelegenheit wie echte Spieler.

## Fernsicht

`"far": 96` zeigt das Gelände bis 96 Chunks (1536 Blöcke) in jede Richtung. Mojangs Server erzeugt es aus demselben Seed. Das dauert beim ersten Mal je Ort etwa 10 bis 15 Minuten und braucht rund 200 MB, danach liegt es im Cache. Kleinere Werte gehen schneller. Bis 240 Blöcke bleibt jeder Block einzeln, dahinter sind je zwei, ab 640 Blöcken je vier zusammengefasst. Mobs und Pflanzen mit Einzelheiten gibt es nur in der Aufnahme selbst. Die Fernsicht gibt es nur im Look `vv`.

## Lange Fahrt ohne Schnitt

`packlab/py/packlab/tour.py` fliegt durch große erzeugte Welten, auch durch Höhlen, Meere, Nether und Ende. Braucht zusätzlich `pip install scipy`. Der Ablauf in Python:

| Schritt | Werkzeug |
|---|---|
| 1. Gelände erzeugen | `far.generate(ordner, seed, mitte, chunks, dimension="nether")`, ohne `dimension` die Oberwelt |
| 2. Land öffnen, Portale bauen | `land = tour.Land([ordner], edits)`, `tour.gate` sucht einen Platz, `tour.portal` baut den Rahmen |
| 3. Orte finden | `tour.maps`, `tour.clearings` (freie Plätze je Biom), `tour.pockets` (Höhlen je Biom) |
| 4. Weg legen | `tour.glide` über Land, `tour.burrow` durch Höhlen, `tour.swoop` taucht zu den Mobs hinab, `tour.dig` räumt den Flugweg frei |
| 5. Tempo und Blick | `tour.pace`, `tour.gaze` (dreht nie schneller als 75° in der Sekunde) |
| 6. Mobs | `tour.stage` stellt sie dahin, wo die Kamera sie frei sieht, `tour.record` lässt Mojangs Server sie spielen |
| 7. Stücke rendern | `land.near(x, z, breite, tiefe)` ist die Aufnahme für ein Stück, `far.cut` die Fernsicht darum. Stücke mit `from` und `since` (Sekunde der Fahrt) passen in Sonne, Wolken, Wasser und Mobs nahtlos aneinander |

## HUD

`"hud": false` (Vorgabe), `true` oder genauer:

```json
{"platform": "ipad", "scale": 3, "state": {"health": 9, "selected": 2}, "position": true,
 "keys": [{"t": 2, "health": 5, "title": "Nebelhafen"}, {"t": 4, "off": true}, {"t": 5, "off": false, "screen": "inventar"}]}
```

`{"t": 2, "type": "/give @s diamond", "cps": 12, "hold": 0.6}` öffnet den Chat und tippt den Command sichtbar ein. Damit er auch wirkt, dieselbe Zeile in `world.cues` zu dem Zeitpunkt ausführen, an dem das Tippen fertig ist.

`keys` ändert den Spielstand oder schaltet das HUD mitten im Film. HUD-Packs wirken wie bei `packlab ui`. `"position": true` setzt die Koordinaten der Kamera ein. `"state": {"toggles": {"gruppe": 1}}` schaltet Reiter und Schalter des Packs. Live-Fenster mit `3d_structure_renderer` zeichnet nur das Spiel selbst, sie bleiben leer.

## Ton

Bei Aufnahmen an, sonst nur mit `sounds`. Es klingen: Rufe, Schritte, Treffer, Tod und Angriff der Mobs, Pfeile, Explosionen, Regen, Gewitter und die Umgebung des Bioms, dazu `sound_effects` aus eigenen Animationen und Controllern. Eigene `sounds.json` und `sound_definitions.json` gelten wie im Spiel. Links, rechts und Entfernung folgen der Kamera.

- `"sound": {"reach": 2, "volume": 0.8}`: Im Spiel hört man Tiere nur 16 Blöcke weit. `reach` vergrößert das für Kameras in der Ferne.
- `"sounds": [{"t": 1, "sound": "mein.ton", "at": "cow", "volume": 1, "pitch": 1}]`, `at` auch als Ort oder ohne (dann überall gleich laut).
- `"music": "mein.stueck"`. Mojangs Musik liegt nicht in den offiziellen Beispieldateien.

## Dauer

Auf 4 Kernen ohne Grafikkarte, je Bild in 1280 × 720, dazu einige Sekunden Aufbau je Einstellung (mit Fernsicht etwa 20):

| Look | Zeit |
|---|---|
| `classic` | etwa 0,15 s |
| `vv` | etwa 0,4 s, mit Fernsicht 0,7 s |
| `shader` | etwa 0,3 s mit `HIGH`, dazu einmal 10 bis 40 s zum Übersetzen des Shaders |

Erst mit `--size 640x360 --fps 10` ansehen, dann groß rendern.

## Wie genau ist das?

| Teil | Stand |
|---|---|
| Gelände, Wege, Kopf- und Körperdrehung der Mobs | Original, Tick für Tick aus Mojangs Server |
| Beine, Flügel, Ohren | Mojangs Animationsdateien, nach der Dokumentation gerechnet |
| Spieler | Weg, Tempo und Sprünge rechnet Mojangs Server. Wippen und Zuschlagen in der Ich-Sicht sind nach bekannten Zahlen des Spiels gebaut und nicht Bild für Bild verglichen |
| Sonne | Bahn und Tempo wie im Spiel, 20 Minuten je Tag |
| Fernsicht | echtes Gelände aus Mojangs Server, ab 240 Blöcken gröber gezeichnet |
| Sounddateien und Regeln, wann etwas klingt | Mojangs Dateien. Die Lautstärke im Raum ist nachgebaut und nicht mit dem Spiel verglichen |
| Klassischer Look | Gras, Himmel und Nacht weichen höchstens um eine von 255 Stufen von Microsofts Bildschirmfotos ab |
| Complementary Reimagined | sein eigener, unveränderter Code. Welt und Mobs kommen aus Bedrock, deshalb sehen Bedrock-Modelle auch so aus |
| Vibrant Visuals | Näherung. Mojang veröffentlicht den Shader nicht. Dateien und Werte sind echt, Helligkeit und Farben an Microsofts Doku-Bildern geeicht, Schatten bewusst etwas heller. Nether, Ende und die Reihenfolge der sechs Himmelsbilder ließen sich nicht vergleichen, Spiegelungen gibt es nur auf Wasser |
| Fehlt | Partikel, Blöcke, die sich während der Aufnahme ändern (Türen, Krater), Bettfarben und Schildtexte in Aufnahmen, der gehaltene Gegenstand im Shader-Look, Gegenstände mit eigenem Hand-Modell (Bogen, Schild, Dreizack) in der Hand eines Spielers, `.material.bin` |
