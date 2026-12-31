# WORKLOG - Minecraft, but it's GTA

## 1. Idea & hook
Comment wish + a famous game mash-up as a title ("Minecraft, but ..." format), five escalation steps in 19 s.

## 2. Facts & numbers
Iron golems attack players who hurt villagers and attack by throwing their target upwards; hurting a villager adds negative gossip, which raises that villager's trade prices; a trade's emerald cost is capped at 64 (one stack). Farmer novice trade: 1 emerald -> 6 bread. The jump from 1 to 64 is the cap shown as a joke. No logos, fonts or assets of any other game: the stars and the title are drawn here.

## 3. Script & timing
Lines in `script.md`; every event time comes from the detected pauses of the voice lines (`build_audio.py` -> `timeline.json`). Effects on spoken lines are quiet (masking check in `work/logs/build_audio.log`, all <= -9 dB).

## 4. Visual design
2D side view, world zoom 1.45 around the ground line (ground at y 1300), vanilla textures (grass side, dirt, oak planks/log, cobblestone, glass, hay, bread, emerald), own pixel-art villager (10x20) and iron golem (16x21), star HUD top right, captions y 1480, bubbles above the stickman.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>
./make.sh 95_minecraft_gta --stills 0.1,... --out <scratch>
./make.sh 95_minecraft_gta
```
