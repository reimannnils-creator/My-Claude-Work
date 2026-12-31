# WORKLOG - One 18-inch pizza or two 12-inch pizzas?

## 1. Idea & hook
Everybody has an opinion on pizza; the answer is counter-intuitive.

## 2. Facts & numbers
Asserted in build_audio.py and scene.js: round(254.47) = 254, round(226.19) = 226, ratio 1.125. (The first take said 255 - re-generated as 254.)

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
a3 has 3 pauses (asserted).

## 4. Visual design
Hook in the first frame (the thumbnail), voices river/sunny narrator + honey stickman, ends with a question card (comment chips) and an animated SUBSCRIBE button (cursor click, bell). Captions sit at y 1120 (math) / 1440 (Minecraft) - above the Shorts UI that covers roughly the bottom 15 %. Photo cut-out with soft shadow and glow.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river (narrator) + honey (stickman) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 61_math_pizza-size --stills <times> --out /tmp/s
./make.sh 61_math_pizza-size
```

## 6. Problems & fixes
* Narration said 255 for 254.47 - line a3 regenerated.
* Stickman small - kept (space for bubbles).

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest -20 dB
* Loudness: `work/checks/final_video.txt`; 26.18 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.0, 1.0, 5.0, 7.0, 10.0, 14.0, 16.5, 19.0, 22.0, 23.5, 24.5, 25.5, and the contact sheet.
* Open: not listened to by a human.
