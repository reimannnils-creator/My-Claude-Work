# WORKLOG - How many items does each fuel smelt?

## 1. Idea & hook
Surprise answers (a kelp block beats a blaze rod).

## 2. Facts & numbers
Java burn times: planks 300 ticks, coal 1600, blaze rod 2400, dried kelp block 4001, lava bucket 20000; smelting one item takes 200 ticks = 10 s, so 1.5 / 8 / 12 / 20 / 100 items (asserted in build_audio.py).

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Fuel throw at each row start, numbers on the spoken value.

## 4. Visual design
Furnace (front, front_on), fuel icons from item/block textures, flame particles.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice sunny (narrator) + honey (stickman) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 58_minecraft_furnace-fuel --stills <times> --out /tmp/s
./make.sh 58_minecraft_furnace-fuel
```

## 6. Problems & fixes
* Bubble overlapped the board bottom - panel shortened.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest -15.7 dB
* Loudness: `work/checks/final_video.txt`; 18.55 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 1.5, 4.0, 5.3, 7.5, 9.2, 11.0, 12.0, 13.0, 14.5, 17.0, and the contact sheet.
* Open: not listened to by a human.
