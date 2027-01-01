# Commands, Welttypen, Physik (`cmd`)

PackLab ahmt keine Commands und keine Mob-Physik nach. Alles läuft in Mojangs Bedrock-Server, die Antworten sind die Meldungen des Spiels.

```bash
packlab/packlab cmd "summon zombie 0 -60 0" "testfor @e[type=zombie]"
packlab/packlab cmd --player Alex "give Alex diamond 3" "testfor @a[hasitem={item=diamond}]"
packlab/packlab cmd --pack MeinAddon.mcaddon --world normal --seed 42 --file befehle.txt
```

- Vor Blöcken und Mobs ohne Spieler: `tickingarea add circle 0 0 0 2`, sonst ist nichts geladen (wie im Spiel).
- `--player Name` meldet einen echten Client als Operator an (braucht Go).
- Die Commands laufen als Serverkonsole. Für „als Spieler“: `execute as Alex at @s run …`.
- `help 1` bis `help 46` zeigt die Syntax aller Commands der installierten Version.
- Ein Beispiel je Command steht in `tests/commands.txt`.

## Welttypen (`--world`, im Film `world.type`)

| Wert | Welt |
|---|---|
| `normal` | unendliche Welt aus dem Seed, Mojangs Generator (gleiche Version = gleiche Welt) |
| `flat` | Grundgestein, 2 × Erde, Gras |
| `flat:bedrock,3*stone,grass_block` | eigene Schichten von unten |
| `void` | nur Luft |
| `old` | die begrenzte alte Welt |

Amplified, Large Biomes und Single Biome gibt es in Bedrock nicht (nur Java). Nether und Ende: `execute in nether run …`.

## Abgleich mit minecraft.wiki

Stand Bedrock 1.26.71. Wo Wiki und Server abweichen, gilt in PackLab der Server, z. B. `daylock true` → 6000 (Wiki: 5000), `execute if blocks` ohne Abbruch über 32768 Blöcke.

## Grenzen

- Stille Commands (`say`, `me`) haben keine Ausgabe. Meldungen, die verspätet kommen, können beim nächsten Command stehen.
- Nur Commands des dedizierten Servers. Befehle, die nur Bildschirm oder Gerät betreffen (`/camera`, `/particle`, `/title`), werden an die Spieler geschickt. Ob sie dort richtig aussehen, prüft der Server nicht; im Film zeichnet PackLab nur, was [film.md](film.md) nennt.
- Bildung-Edition-Commands fehlen im dedizierten Server.
- Die Physik ist die des Servers (Fallkurve gegen `v = (v + 0,08) · 0,98` geprüft). Die Bilder dazu zeichnet PackLab selbst.
