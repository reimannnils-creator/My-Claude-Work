# WORKLOG - Bedwars stickman Short (episode 74)

## 1. Idea & hook
Every idea exists as a Short and a long video (owner's rule, 21.11.2026). Retention data of the channel: action stories hold best when something happens every second, so the Short starts
with the payoff (TNT fuse -> boom -> BED DESTROYED!) and only then shows how it got there, sped up.

## 2. Cut (long-video seconds -> speed)
cold open 46.2-48.2 (1x) | title slam 0.5-1.9 (1x) | GO + bed defence 5.8-9.1 (2.2x) | generator + shop (3.4x) | bridge race (3.0x) | chest + stand-off (1.6x) | first fight (2.0x) |
apple, gap, walls (2.4x) | island fight + fuse (2.0x) | explosion again 46.2-49.1 (1x) | final duel (2.1x) | VICTORY 65.4-69.9 (1x) | GG / subscribe 73.5-76.1 (1x) -> 39.5 s.
Fade-out in the last 0.5 s is a Short-only event (`only("short")`).

## 3. Differences to the long video
Portrait camera (0.55 of the width, anchor 44 %), titles bigger, no scoreboard, hotbar above the Shorts UI zone, sounds re-timed through the same time map (quiet effects thinned out while the
cut runs fast, the explosion exists twice), music start chosen so the last chord of "Hunted" lands on VICTORY, synthesised outro under the end card.

## 4. Build steps
```
cd XX_animations
STAGE_NOAUDIO=1 ./make.sh 74_minecraft_bedwars-short --stills 0.7,6,20,34 --out <scratch>
./make.sh 74_minecraft_bedwars-short
```

## 5. Problems & fixes
* Scoreboard covered the fighters in portrait -> hidden in 9:16.
* Title too small in 9:16 -> full size with automatic fit to 92 % of the width (also fixes long sub lines).
* Fireworks left the frame in portrait -> bursts 3-5 blocks above the head instead of 7-9.

## 6. Final checks
Stills reviewed (contact sheet in `work/stills`), loudness `work/checks/final_video.txt`: 39.53 s, 1080x1920, 30 fps, -14.4 LUFS, true peak -2.8 dBFS. Open: not listened to by a human.
