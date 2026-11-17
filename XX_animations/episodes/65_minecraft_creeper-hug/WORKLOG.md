# WORKLOG - Why do creepers explode? Nobody hugs them

## 1. Idea & hook
Joke in the first line, instant visual.

## 2. Facts & numbers
Charged creeper (struck by lightning): explosion power 6 instead of 3 - from memory of the wiki, to be confirmed in game.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Booms placed in the gaps between lines (masking check).

## 4. Visual design
Hook in the first frame (the thumbnail), voices river/sunny narrator + honey stickman, ends with a question card (comment chips) and an animated SUBSCRIBE button (cursor click, bell). Captions sit at y 1120 (math) / 1440 (Minecraft) - above the Shorts UI that covers roughly the bottom 15 %. Creeper = original entity texture as 3D boxes; charged = hue-rotated with a glow; rain, lightning bolt, flashes.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice sunny (narrator) + honey (stickman) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 65_minecraft_creeper-hug --stills <times> --out /tmp/s
./make.sh 65_minecraft_creeper-hug
```

## 6. Problems & fixes
* Charged creeper was pink (hue-rotate 170) - now 72.
* Booms covered the next line - shortened and moved into the gaps.
* Characters enlarged.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest -12 dB
* Loudness: `work/checks/final_video.txt`; 20.51 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.0 ... 19.0, and the contact sheet.
* Open: not listened to by a human.
