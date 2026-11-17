# WORKLOG - 100 kg of watermelons: 99 % -> 98 % water

## 1. Idea & hook
The answer (50) shocks almost everybody; viewers comment their guess.

## 2. Facts & numbers
100 * 0.01 = 1 kg dry; 1 / 0.02 = 50 (asserted).

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
b6 has 3 pauses; cubes appear on "one kilo is two percent".

## 4. Visual design
Hook in the first frame (the thumbnail), voices river/sunny narrator + honey stickman, ends with a question card (comment chips) and an animated SUBSCRIBE button (cursor click, bell). Captions sit at y 1120 (math) / 1440 (Minecraft) - above the Shorts UI that covers roughly the bottom 15 %.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river (narrator) + honey (stickman) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 62_math_watermelon-water --stills <times> --out /tmp/s
./make.sh 62_math_watermelon-water
```

## 6. Problems & fixes
* Sun collided with the headline - moved next to the watermelon.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all under -18 dB
* Loudness: `work/checks/final_video.txt`; 29.31 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.0, 3.5, 6.0, 8.0, 11.0, 13.0, 15.0, 16.5, 19.0, 21.5, 23.5, 27.5, and the contact sheet.
* Open: not listened to by a human.
