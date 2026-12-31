# WORKLOG - Math! 142857, the number that rotates

## 1. Idea & hook
A famous number trick.

## 2. Facts & numbers
All products checked in scene.js (digit rotation and 999999 = 10^6 - 1).

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Pause layout asserted.

## 4. Visual design
Math Bites style; each digit has a fixed colour so the rotation is visible.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river (speed 0.97) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 60_math_142857 --stills <times> --out /tmp/s
./make.sh 60_math_142857
```

## 6. Problems & fixes
* The "same digits" label and an extra 999999 collided with the captions - moved / removed.
* The 999999 ding masked "nine" (-10.6 dB) - gain 0.15.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest -18 dB
* Loudness: `work/checks/final_video.txt`; 26.73 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 2.0, 4.0, 7.8, 9.5, 11.5, 14.0, 16.0, 17.0, 20.5, 22.5, 25.0, and the contact sheet.
* Open: not listened to by a human.
