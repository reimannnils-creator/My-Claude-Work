# WORKLOG - Never dig straight down part 2 (realistic edition)

## 1. Idea & hook
Sequel to the 'never dig' series (Never dig straight up 6,255 views) and a direct answer to a critic: the joke is dramatic irony (the viewer sees the lava glow before he does).

## 2. Facts & numbers
Layers as in the game since 1.18: grass/dirt at the surface, stone above Y 0, deepslate below Y 0 (hardness 3 vs 1.5, so about twice as slow to mine); diamonds are most common deep down (around Y -59); deep caves are often filled with lava. The "20 minutes" and the clock are a dramatization; nothing else claims exact numbers.

## 3. Script & timing
Lines and lengths in `script.md`; every event time comes from the detected pauses of the voice lines (`build_audio.py` -> `timeline.json`), so picture and sound share one source. Effects on top of spoken lines are quiet (masking check in `work/logs/build_audio.log`, all lines <= -9 dB).

## 4. Visual design
Vanilla 1.21.11 textures (grass side, dirt, stone, deepslate + ores, deepslate diamond ore, lava, oak tree, iron pickaxe, destroy stages), block size 120 px, feet at y 1080, darkness grows with depth, lava light, captions y 1460, death screen in Minecraft style.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>      # voices generated with Claude Hub
./make.sh 93_minecraft_dig-down-realistic --stills 0.1,... --out <scratch>     # preview frames, checked for overlaps
./make.sh 93_minecraft_dig-down-realistic                                     # full build
```
