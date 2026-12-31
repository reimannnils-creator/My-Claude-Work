# WORKLOG - How many blocks can each pickaxe mine?

## 1. Idea & hook
Third tier-ranking short (pickaxe tiers, sword tiers).

## 2. Facts & numbers
Java Edition durability: gold 32, wood 59, stone 131, iron 250, diamond 1561, netherite 2031; one use per mined block; no Unbreaking (asserted in the scene). Copper pickaxe (190) left out on purpose.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Rows at the matching word, numbers when said; pause layout asserted.

## 4. Visual design
Board with item textures and proportional bars (linear, so gold is tiny).

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice sunny (narrator) + honey (stickman) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 57_minecraft_pickaxe-durability --stills <times> --out /tmp/s
./make.sh 57_minecraft_pickaxe-durability
```

## 6. Problems & fixes
* Speech bubble covered the last row - panel shortened.
* Row pop masked the start of d2 - gain 0.1.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest -16 dB
* Loudness: `work/checks/final_video.txt`; 23.38 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 1.5, 5.1, 6.6, 9.0, 10.5, 13.0, 15.5, 17.5, 19.5, 22.0, and the contact sheet.
* Open: not listened to by a human.
