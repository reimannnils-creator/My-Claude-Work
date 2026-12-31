# WORKLOG - Math! 111111111² = 12345678987654321

## 1. Idea & hook
A satisfying pattern with a short reason.

## 2. Facts & numbers
Checked with BigInt in scene.js; pattern breaks at ten ones (carries).

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Rows 4-8 spread over line b3; events on detected pauses.

## 4. Visual design
Math Bites style.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river (speed 0.97) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 52_math_ones-squared --stills <times> --out /tmp/s
./make.sh 52_math_ones-squared
```

## 6. Problems & fixes
none so far

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all under the limit
* Loudness: `work/checks/final_video.txt`; 24.27 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 2.5, 6.5, 11.5, 15.0, 17.5, 20.0, 23.5, and the contact sheet.
* Open: not listened to by a human.
