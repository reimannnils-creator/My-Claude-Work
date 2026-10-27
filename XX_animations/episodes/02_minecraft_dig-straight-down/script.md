# Episode 02 – Minecraft Stickman #1: „Never dig straight down“

**Länge:** 29,2 s · **Format:** 1080×1920, 30 fps · **Stimmen:** ElevenLabs `eleven_multilingual_v2`; Erzähler `spark` (speed 1.08), Stickman `storm` (speed 1.0–1.08)

**Pointe:** Der Stickman findet Diamanten, baut sie mit der **Holzspitzhacke** ab (null Drop), und dann fällt ein **Creeper** durch den Schacht. Dessen Explosion baut die übrigen Erze besser ab als er: *Creeper 3 – You 0*.

## Skript und Storyboard

| Zeit | Zeile | Bild / Sound |
|------|-------|--------------|
| 0:00 | – | Hook-Titel **NEVER DIG / STRAIGHT DOWN** in der Minecraft-Schrift, Stickman steht mit Holzspitzhacke an der Oberfläche |
| 0:00,4 | Erzähler: *„Rule number one of Minecraft: never dig straight down.“* | Titel-Slam (Wumms), Untertitel |
| 0:03,8 | Stickman: *„Relax. What could possibly go wrong?“* | Sprechblase |
| 0:06,5 | – | Er gräbt dreimal nach unten: Spitzhacke schwingt, Risstexturen, Block bricht (Chips aus der echten Blocktextur), Fall, Landung. Kamera folgt |
| 0:09,8 | Stickman: *„Wait… is that… DIAMONDS?!“* | Stein verwandelt sich in Diamanterz, weißer Blitz + Funkeln |
| 0:12,3 | Stickman: *„I'm rich! I'm so rich!“* | Jubelsprünge, XP-Orb-Sounds |
| 0:14,6 | – | Dreimal draufhauen, der Erzblock bricht, er fällt ins Loch. **Nichts droppt** (Grillen + Cartoon-Posaune) |
| 0:17,4 | Erzähler: *„Wooden pickaxe. Zero diamonds.“* | Item-Tooltip: **Wooden Pickaxe, Cannot mine Diamond Ore** |
| 0:19,8 | Stickman: *„Seriously?“* | Genervter Blick |
| 0:20,9 | – | Ein **Creeper** fällt durch den Schacht und landet auf seinem Kopf. Zischen, Aufblähen, Blinken, Musik setzt aus |
| 0:23,4 | – | **BOOM**: Weißblitz, Kamerawackeln, Klötzchen-Explosion, Stickman zerfällt in Einzelteile, Krater. Drei Diamanten springen heraus |
| 0:25,1 | Erzähler: *„The creeper just out-mined you. Follow for part two!“* | Scoreboard **Diamonds Mined: Creeper 3 / You 0**, Minecraft-Button „FOLLOW FOR PART 2“ |

## Upload-Texte

**Titel:** `Never Dig Straight Down (Minecraft Stickman) #shorts`

**Beschreibung:**
> Rule number one of Minecraft. Stickman finds diamonds, brings the wrong pickaxe, and a creeper shows him how mining is really done.
> Part 2 coming soon!
> #minecraft #stickman #animation #shorts #creeper

**Tags:** minecraft, stickman, minecraft animation, creeper, diamonds, minecraft funny, shorts, stickman animation

## Technik

- Alle Texturen sind die **Original-Minecraft-Texturen** (Version 1.21.11): `grass_block_side`, `dirt`, `stone`, `coal_ore`, `iron_ore`, `diamond_ore`, `oak_log`, `oak_leaves` (grün getönt), `destroy_stage_*`, `wooden_pickaxe`, `diamond`, Creeper-Skin (Front aus der 64×32-UV-Karte zusammengesetzt), `font/ascii.png` (für alle Minecraft-Texte) und `sun`. Siehe `textures.list`.
- Events (Hiebe, Brüche, Landungen, Creeper, Explosion, Scoreboard) stehen zentral in `build_audio.py`; Animation und Sound lesen dieselben Zeiten.
- Neu bauen: `./make.sh 02_minecraft_dig-straight-down` (aus `XX_animations/`, lädt die Texturen bei Bedarf selbst).
- Stimmzeilen neu erzeugen: Texte aus der Tabelle; Dateien `n1 s1 s2 s3 n2 s4 n3` in `audio/voice/`.
