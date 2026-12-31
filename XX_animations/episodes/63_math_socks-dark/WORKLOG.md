# WORKLOG - Socks in the dark

## 1. Idea & hook
Relatable and funny.

## 2. Facts & numbers
Asserted in build_audio.py and scene.js.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
c5 has 2 pauses (asserted).

## 4. Visual design
Hook in the first frame (the thumbnail), voices river/sunny narrator + honey stickman, ends with a question card (comment chips) and an animated SUBSCRIBE button (cursor click, bell). Captions sit at y 1120 (math) / 1440 (Minecraft) - above the Shorts UI that covers roughly the bottom 15 %.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river (narrator) + honey (stickman) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 63_math_socks-dark --stills <times> --out /tmp/s
./make.sh 63_math_socks-dark
```

## 6. Problems & fixes
* The hook frame had nothing in the top half - hero socks with "?" added.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest -17 dB
* Loudness: `work/checks/final_video.txt`; 24.18 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.0, 3.0, 5.0, 7.5, 9.8, 12.5, 13.2, 14.0, 16.0, 18.5, 20.0, 22.8, and the contact sheet.
* Open: not listened to by a human.
