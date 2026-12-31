# WORKLOG - How long does it take to mine obsidian?

## 1. Idea & hook
Ranking format like the pickaxe and sword tiers shorts.

## 2. Facts & numbers
Java: break time = ceil(1 / (speed / hardness / 30)) ticks with the correct tool; obsidian hardness 50; diamond speed 8 -> 188 ticks = 9.4 s; netherite 9 -> 167 ticks = 8.35 s; Efficiency V adds 5^2 + 1 = 26 -> speed 34 -> 45 ticks = 2.25 s (asserted in build_audio.py and scene.js). No haste, not underwater, on the ground.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Runs start at the matching line; run length = real time / 4; hits every 0.35 s.

## 4. Visual design
Obsidian, pickaxes and destroy stages = original textures; board bars proportional to time; portal built from 10 obsidian blocks.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice sunny (narrator) + honey (stickman) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 54_minecraft_obsidian-time --stills <times> --out /tmp/s
./make.sh 54_minecraft_obsidian-time
```

## 6. Problems & fixes
* Glint drew a purple square - now a tinted sprite silhouette.
* Speech bubble and follow button overlapped the board/portal - moved.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest -17.8 dB
* Loudness: `work/checks/final_video.txt`; 19.53 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 1.5, 4.0, 5.6, 7.2, 8.6, 10.9, 11.5, 12.2, 14.3, 16.0, 18.5, and the contact sheet.
* Open: not listened to by a human.
