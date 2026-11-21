# WORKLOG - Minecraft speedrun stickman Short (episode 76)

## 1. Idea & hook
Every idea exists as a Short and a long video. The hook is the dragon (the biggest picture of the story) swooping down with its growl; then the title slam and the timer starts running fast.
The timer is the tempo ramp made visible: 00:21 after the tree, 04:08 in the Nether, 08:49 at the eyes, 11:47.32 frozen green when the dragon dies.

## 2. Cut (long-video seconds -> speed)
cold open perch-1.7 .. perch+0.9 (1x) | title slam 0.2-1.6 (1x) | GO + tree 4.5-10.6 (1.7x) | staircase, iron, furnace 10.6-21.8 (2.9x) | lava cast 21.8-27.8 (2.0x) | portal 27.8-33.1 (1.7x) |
Nether 33.1-53.5 (2.8x) | eyes + stronghold 53.5-64.5 (2.1x) | End: crystals, swoop (2.0x) | bed bombs, death, timer stop (1x) | SPEEDRUN COMPLETE + end card (1x) -> 49.0 s.
The fade-out of the last 0.5 s is a Short-only event.

## 3. Differences to the long video
Portrait camera (0.55 of the width, 15 blocks wide in the bed-bomb scene so RED and the dragon fit), titles at full size with automatic width fit, no scoreboard, hotbar above the Shorts UI zone,
sounds re-timed through the same time map (quiet effects dropped while the cut runs fast), music start chosen from the dragon's death, synthesised outro under the end card.

## 4. Build steps
```
cd XX_animations
STAGE_NOAUDIO=1 ./make.sh 76_minecraft_speedrun-short --stills 2,12,30,45 --out <scratch>
./make.sh 76_minecraft_speedrun-short
```

## 5. Problems & fixes
* RED was cut off at the left edge in the End scene (portrait is only 12 blocks wide) -> wider portrait camera for that scene (`wp=15`).

## 6. Final checks
Stills reviewed (contact sheet in `work/stills`), loudness `work/checks/final_video.txt`: 49.03 s, 1080x1920, 30 fps, -14.2 LUFS, LRA 5.6 LU, true peak -3.3 dBFS. Open: not listened to by a human.
