# Bedrock-Commands: Kurzreferenz

Eigene Zusammenfassung, geprüft an Mojangs Server 1.26.71 und mit minecraft.wiki verglichen. Volle Syntax der installierten Version: `packlab cmd "help 1"` … `"help 46"`. Bei Zweifel ausprobieren.

## Ziele und Koordinaten
- `@p` nächster Spieler, `@a` alle Spieler, `@r` zufällig, `@e` alle Entities, `@s` Ausführender, `@n` nächstes Entity.
- Filter: `type=!zombie`, `name=`, `tag=`, `family=monster`, `r=`/`rm=` (Abstand), `c=` (Anzahl, negativ = fernste), `x= y= z= dx= dy= dz=`, `rx/rxm ry/rym`, `m=creative`, `l/lm`, `scores={punkte=5..}`, `hasitem={item=diamond}`.
- `~ ~1 ~` relativ zur Position, `^ ^ ^3` relativ zur Blickrichtung.

## Häufige Commands
| Zweck | Beispiel |
|---|---|
| Item | `give @s diamond 3`, `clear @s`, `replaceitem entity @s slot.armor.head 0 diamond_helmet`, `enchant @s sharpness 3` |
| Mob | `summon zombie ~ ~ ~5`, `kill @e[type=zombie]`, `effect @e speed 30 1`, `damage @e 4`, `ride @s start_riding @e[type=boat,c=1]` |
| Welt | `setblock ~ ~ ~ stone`, `fill ~-2 ~ ~-2 ~2 ~ ~2 oak_planks`, `clone …`, `structure save/load`, `place structure minecraft:trial_chambers ~ ~ ~` |
| Zeit, Wetter, Regeln | `time set midnight`, `weather rain`, `gamerule dodaylightcycle false`, `difficulty easy` |
| Bewegen | `tp @s 0 -60 0 90 0`, `spreadplayers 0 0 1 5 @a`, `locate biome minecraft:plains`, `locate structure village` |
| Anzeige | `title @s title Text`, `title @s actionbar Text`, `tellraw @a {"rawtext":[{"text":"x"}]}`, `say`, `scoreboard objectives add p dummy` |
| Ablauf | `execute as @a at @s run …`, `execute if block ~ ~-1 ~ grass_block run …`, `schedule`, `function`, `scriptevent ns:id text` |
| Kamera, Effekte | `camera @s set minecraft:free pos 0 5 0 facing @p`, `camerashake add @s 1 2`, `particle`, `playsound random.orb @s`, `fog`, `hud @s hide all` |

## Fallen
- `locate biome` und `recipe give` brauchen den Namensraum (`minecraft:plains`).
- Ohne Spieler oder `tickingarea add circle 0 0 0 2` ist nichts geladen: `summon`/`setblock` scheitern.
- Grenzen: `fill` 32768 Blöcke, `clone` 655360, Verzauberung höchstens Stufe des Items, `effect`-Stärke bis 255.
- `daylock true` hält bei 6000. `clone … replace move` darf sich nicht überlappen. `execute if blocks` läuft auch über 32768.
- `amplified`, `large biomes` gibt es in Bedrock nicht.
