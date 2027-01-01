# Videos von Commands (`video`)

```bash
packlab/packlab video "give @s diamond_sword" "summon zombie ~ ~ ~-4" "time set midnight" "title @s title Nacht" -o nacht.mp4
```

Je Command: Er wird im Chat getippt, ein simulierter Spieler „Steve“ führt ihn in Mojangs Server aus, die Antwort des Spiels erscheint im Chat.

| Option | Wirkung |
|---|---|
| `--file befehle.txt` | ein Command je Zeile |
| `--world`, `--seed` | `flat` (Vorgabe), `void`, `normal`, `old`, `flat:bedrock,2*dirt,grass_block` |
| `--pack X.mcaddon` | Add-on oder Textur-Pack aktiv (mehrfach) |
| `--camera '{…}'` | Vorgabe `{"player": "third", "of": "Steve", "distance": 6}`; alle Kameras aus [film.md](film.md), z. B. `{"pos": [8, "+5", 8], "at": [0, "+1", 0]}` |
| `--size`, `--fps`, `--pause` | Bild (1280x720), Bilder je Sekunde (30), Zeit nach jedem Command (2.5 s) |
| `--shader` | Complementary Reimagined (vorher `setup --shader`) |

Der Spieler steht auf 0/0 und schaut nach Norden: `~ ~ ~-4` ist vier Blöcke vor ihm.

## Was im Bild ankommt

- Sichtbar: Mobs, Blöcke beim Start der Aufnahme, Bewegung, `time set`, `title`.
- **Nicht sichtbar:** Blöcke, die sich während der Aufnahme ändern (`setblock`, `fill`, `clone`), Partikel, Wetterwechsel, `/camera`, `/hud`, Effekt-Anzeigen. Die Antwort im Chat erscheint trotzdem. Bauten deshalb vorher anlegen: eigenes Drehbuch mit `world.commands`.
- Die Leiste unten bleibt leer, auch nach `give`.
- Die Chat-Antworten stammen aus einem zweiten Lauf mit echtem Client (braucht Go). Zufälliges (Koordinaten, Zahlen) kann vom Bild abweichen.
- Mobs verhalten sich echt: ein Zombie greift Steve an.
