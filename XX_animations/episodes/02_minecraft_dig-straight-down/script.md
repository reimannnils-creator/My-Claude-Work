# Episode 02 – Minecraft Stickman #1: „Never dig straight down“

**Länge:** 27,3 s · **Format:** 1080×1920, 30 fps · **Stimmen:** ElevenLabs `eleven_multilingual_v2`; Erzähler `sunny` (speed 1.08), Stickman `honey` (speed 1.0–1.08). Gemessene Grundtonhöhe: sunny ≈ 181 Hz, honey ≈ 266 Hz, also klar unterscheidbar

**Pointe:** Der Stickman findet Diamanten, baut sie mit der **Holzspitzhacke** ab (null Drop), und dann fällt ein **Creeper** durch den Schacht. Dessen Explosion baut die übrigen Erze besser ab als er: *Creeper 3 – You 0*.

## Skript und Storyboard

| Zeit | Zeile | Bild / Sound |
|------|-------|--------------|
| 0:00,0 | – | Hook-Titel **NEVER DIG / STRAIGHT DOWN** in der Minecraft-Schrift, Stickman steht mit Holzspitzhacke an der Oberfläche. **Vier Diamantblöcke (Block of Diamond) liegen von Anfang an unverändert im Boden** und funkeln leicht. Nichts blitzt oder taucht später auf |
| 0:00,4 | Erzähler: *„Rule number one of Minecraft: never dig straight down.“* | Titel-Slam (Wumms), Untertitel |
| 0:03,7 | Stickman: *„Relax. What could possibly go wrong?“* | Sprechblase |
| 0:06,1 | – | Er gräbt dreimal nach unten: Spitzhacke schwingt, Risstexturen, Block bricht (Chips aus der echten Blocktextur), Fall, Landung. Kamera folgt |
| 0:09,3 | Stickman: *„Wait… is that… DIAMONDS?!“* | Zusätzliches Funkeln beim „DIAMONDS“, die Blöcke selbst bleiben unverändert |
| 0:11,4 | Stickman: *„I'm rich! I'm so rich!“* | Jubelsprünge, XP-Orb-Sounds |
| 0:13,3 | – | Dreimal draufhauen, der Diamantblock bricht, er fällt ins Loch. **Nichts droppt** (Grillen + Cartoon-Posaune) |
| 0:16,1 | Erzähler: *„Wooden pickaxe. Zero diamonds.“* | Item-Tooltip: **Wooden Pickaxe, Cannot mine Block of Diamond** |
| 0:18,4 | Stickman: *„Seriously?“* | Genervter Blick |
| 0:19,5 | – | Ein **Creeper** fällt durch den Schacht und landet auf seinem Kopf. Zischen, Aufblähen, Blinken, Musik setzt aus |
| 0:22,0 | – | **BOOM**: Weißblitz, Kamerawackeln, Klötzchen-Explosion, Stickman zerfällt in Einzelteile, Krater. Drei Diamantblöcke springen heraus |
| 0:23,7 | Erzähler: *„The creeper just out-mined you. Follow for more!“* | Scoreboard **Diamonds Mined: Creeper 3 / You 0**, Minecraft-Button „FOLLOW FOR MORE!“ |

## Upload-Texte

**Titel:** `Never Dig Straight Down (Minecraft Stickman) #shorts`

**Beschreibung:**
> Rule number one of Minecraft. Stickman finds diamonds, brings the wrong pickaxe, and a creeper shows him how mining is really done.
> More episodes coming soon!
> #minecraft #stickman #animation #shorts #creeper

**Tags:** minecraft, stickman, minecraft animation, creeper, diamonds, minecraft funny, shorts, stickman animation

## Technik

- Alle Texturen sind die **Original-Minecraft-Texturen** (Version 1.21.11): `grass_block_side`, `dirt`, `stone`, `coal_ore`, `iron_ore`, `diamond_block`, `oak_log`, `oak_leaves` (grün getönt), `destroy_stage_*`, `wooden_pickaxe`, Creeper-Skin (Front aus der 64×32-UV-Karte zusammengesetzt), `font/ascii.png` (für alle Minecraft-Texte) und `sun`. Siehe `textures.list`.
- Events (Hiebe, Brüche, Landungen, Creeper, Explosion, Scoreboard) stehen zentral in `build_audio.py`; Animation und Sound lesen dieselben Zeiten.
- Neu bauen: `./make.sh 02_minecraft_dig-straight-down` (aus `XX_animations/`, lädt die Texturen bei Bedarf selbst).
- Stimmzeilen neu erzeugen: Texte aus der Tabelle; Dateien `n1 s1 s2 s3 n2 s4 n3` in `audio/voice/`.
