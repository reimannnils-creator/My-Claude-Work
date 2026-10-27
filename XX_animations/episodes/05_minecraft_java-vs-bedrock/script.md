# Episode 05 – Minecraft Stickman #2: „POV Java Players / POV Bedrock Players“

**Länge:** 21,1 s · **Format:** 1080×1920, 30 fps · **Stimmen:** ElevenLabs `eleven_multilingual_v2`; Erzähler `sunny`, nervöser Java-Stickman `honey` (speed 0.9). Das Pfeifen des Bedrock-Stickmans ist selbst synthetisiert.

**Gag:** Dieselbe Lücke, dieselbe Brücke (6 Blöcke). Der **blaue** Java-Stickman bridged in Panik (1,3 s pro Block, Schweiß, zitternde Knie, Herzklopfen, Lava unten). Der **grüne** Bedrock-Stickman fastbridged ruhig pfeifend in 1,8 s.

## Storyboard

| Zeit | Zeile | Bild / Sound |
|------|-------|--------------|
| 0:00 | – | Oben (Minecraft-Schrift): **POV: JAVA PLAYERS** |
| 0:00,4 | Erzähler: *„P O V: Java players.“* | blauer Stickman steht am Rand der schwebenden Insel, Lava tief unten |
| 0:03 | Java: *„Okay. Easy. Easy…“* | schaut nach unten, platziert den ersten Cobblestone-Block, schwitzt |
| 0:06 | Java: *„Don't look down. Don't look down.“* | winziger Schritt rückwärts pro Block, „!“ und Gulp-Sound, Herzklopfen |
| 0:08 | Java: *„Almost there… almost…“* | letzter Block, Fersen hängen über der Kante |
| 0:11 | Java: *„I made it. Phew.“* | drüben angekommen, wischt sich die Stirn |
| 0:12,4 | – | schwarze Wipe |
| 0:12,8 | Erzähler: *„P O V: Bedrock players.“* | Titel wechselt zu **POV: BEDROCK PLAYERS**, grüner Stickman |
| 0:15 | – | schnelles, gleichmäßiges Bridgen (alle 0,3 s ein Block), rhythmische Klicks, **Pfeifmelodie** mit aufsteigenden ♪, drüben nach 1,8 s |
| 0:19 | Erzähler: *„Follow for more!“* | Minecraft-Button „FOLLOW FOR MORE!“ |

## Upload-Texte
**Titel:** `POV: Java vs Bedrock bridging (Minecraft Stickman) #shorts`

**Beschreibung:**
> Same gap, same blocks. Java players: pure panic. Bedrock players: whistling. Which one are you?
> #minecraft #java #bedrock #bridging #stickman #shorts

**Tags:** minecraft, java vs bedrock, bridging, fast bridge, stickman animation, minecraft funny

## Technik
- Original-Minecraft-Texturen (siehe `textures.list`): Gras, Erde, Stein, Cobblestone, Lava (animiert), Schrift, Sonne.
- Events (Block-Zeitpunkte, Wipe, Follow) stehen zentral in `build_audio.py`; `N_BLOCKS`, `JAVA_STEP`, `BED_STEP` oben ändern verlängert/verkürzt die Brücke bzw. das Tempo.
- Bauen: `./make.sh 05_minecraft_java-vs-bedrock`.
