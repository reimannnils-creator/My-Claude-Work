# Java Edition: Commands und Videos

Server und Spiel-Client sind Mojangs eigene Programme, von Mojang geladen und auf der CPU ausgeführt. Nichts wird nachgebaut: Was im Video steht, hat das Spiel gezeichnet.

## Einrichten

```bash
apt-get install xvfb xdotool xclip ffmpeg libgl1-mesa-dri libegl-mesa0
```

```bash
packlab/packlab java setup --accept-eula
```

Lädt Server, Client, Bibliotheken, Java-Laufzeit und Spieldateien ohne Töne (etwa 400 MB) nach `~/.cache/packlab/java`. `--version 1.21.4` wählt eine andere Version (geprüft ist nur 26.4.1), `--server-only` lässt den Client weg.
Hosts: piston-meta.mojang.com, piston-data.mojang.com, libraries.minecraft.net, resources.download.minecraft.net.

## Commands

```bash
packlab/packlab java cmd "setblock 0 -60 0 chest" "data get block 0 -60 0"
packlab/packlab java cmd --player "give @p diamond" "title @p title Hallo"
packlab/packlab java syntax execute
```

- Ohne `--player` ist niemand auf dem Server: `@p`, `give`, `title` melden „No player was found“. Geladen ist der Bereich von -48 bis 47.
- `syntax` zeigt alle Schreibweisen aus dem Bericht des Servers selbst. Das ist die verlässliche Quelle, nicht das Gedächtnis.
- Welten: `flat`, `void`, `normal`, `amplified`, `large_biomes`, `single_biome`, `flat:bedrock,3*stone,sand`; dazu `--seed`.

## Videos

```bash
packlab/packlab java video "give @s diamond_sword" "summon zombie ~ ~ ~4" "time set midnight" -o nacht.mp4
```

Jeder Command wird wie von einem Spieler in den Chat getippt; Vorschläge, Antworten und Fehlermeldungen sind die des Spiels. Die Chatzeilen werden auch ausgegeben: so sieht man, ob alles geklappt hat.

Schritte: ein Command (mit oder ohne `/`), `chat:Text`, `wait:3`, `key:e` (Taste nach xdotool, z. B. Inventar). Mit `--file` je Zeile ein Schritt.

| Option | Wirkung |
|---|---|
| `--setup "fill …"` | Aufbau vorab, nicht im Video (mehrfach) |
| `--view first\|back\|front` | Ich-Sicht, von hinten, von vorn |
| `--no-hud` | ohne Leiste und Fadenkreuz (F1) |
| `--at x,y,z` | Standort |
| `--path "x,y,z,yaw,pitch; …"` | Kamerafahrt durch die Punkte, ohne HUD |
| `--duration 10` | Länge in Sekunden |
| `--world`, `--seed`, `--datapack` | Welt und Datapacks |
| `--size 1920x1080`, `--fps`, `--slow` | Bild |

Die Dauer für eine Minute Video liegt bei einigen Minuten: Aufgenommen wird in Zeitlupe (Tickrate des Spiels gesenkt) und danach beschleunigt, weil die CPU nur etwa 20–28 Bilder pro Sekunde zeichnet.

## Grenzen

- Kein Ton.
- Der Spieler heißt Steve, trägt aber die Standard-Haut, die das Spiel diesem Namen zuteilt.
- Nur Vanilla und Datapacks; Resource-Packs und Shader werden nicht geladen.
- In der Zeitlupe laufen Dinge, die nicht am Tick hängen (z. B. der blinkende Cursor), im fertigen Video schneller.
- Bewegen mit WASD und Mausklicks sind nicht vorgesehen; `key:` drückt nur kurz.
