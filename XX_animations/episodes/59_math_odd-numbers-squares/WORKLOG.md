# WORKLOG - Math! Odd numbers add up to squares

## 1. Idea & hook
A visual proof without words.

## 2. Facts & numbers
Checked for n up to 12 in scene.js; an L border around an n x n square has 2n + 1 cells.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Pause layout asserted (q3 has 5 pauses).

## 4. Visual design
Math Bites style.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river (speed 0.97) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 59_math_odd-numbers-squares --stills <times> --out /tmp/s
./make.sh 59_math_odd-numbers-squares
```

## 6. Problems & fixes
none so far

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all under -14 dB
* Loudness: `work/checks/final_video.txt`; 30.12 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 2.0, 4.0, 6.0, 7.5, 10.5, 12.6, 14.5, 16.5, 18.8, 20.6, 24.0, 28.5, and the contact sheet.
* Open: not listened to by a human.
