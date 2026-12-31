# WORKLOG - Shift-craft part 2: the spear

## 1. Idea & hook
Episode 15 format + a viewer wish; the joke is the callback (he does it again), the twist is that this time the sticks run out first.

## 2. Facts & numbers
Java 1.21.11 (Mounts of Mayhem): spear recipe = 1 tip material + 2 sticks in a diagonal (pcgamer.com, pcgamesn.com spear guides). Start 64 diamonds + 64 sticks; by hand 1 spear -> 63 / 62 left; drag split 31 + 31 sticks; shift-click crafts min(63, 31, 31) = 31 -> 32 spears, 32 diamonds left. Asserted in build_audio.py and scene.js (re-simulated slot state).

## 3. Script & timing
Lines and lengths in `script.md`; every event time comes from the detected pauses of the voice lines (`build_audio.py` -> `timeline.json`), so picture and sound share one source. Effects on top of spoken lines are quiet (masking check in `work/logs/build_audio.log`, all lines <= -9 dB).

## 4. Visual design
Same GUI simulation as 15 (slot geometry, cursor, keycap), new background, comment card, recipe ghost hint, glowing slots at the end, captions y 1370, stickman bottom left (y 1690) with speech bubbles, follow button y 1485.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>      # voices generated with Claude Hub
./make.sh 91_minecraft_spear-shift-craft --stills 0.1,... --out <scratch>     # preview frames, checked for overlaps
./make.sh 91_minecraft_spear-shift-craft                                     # full build
```
