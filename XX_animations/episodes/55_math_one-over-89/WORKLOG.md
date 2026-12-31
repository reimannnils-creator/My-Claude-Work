# WORKLOG - Math! 1/89 hides the Fibonacci numbers

## 1. Idea & hook
A surprising link between a plain fraction and Fibonacci.

## 2. Facts & numbers
sum of F_n / 10^(n+1) = 1/89 (checked with BigInt for 40 terms, and 10^24/89 digits, in scene.js). F_7 = 13 carries into the digit of F_6 = 8, so the true digits are 0.0112359...

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
z-style: pause layout asserted; rows spread over the list, digits over the first half of f4, carry highlighted at "carry over".

## 4. Visual design
Math Bites style.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river (speed 0.97) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 55_math_one-over-89 --stills <times> --out /tmp/s
./make.sh 55_math_one-over-89
```

## 6. Problems & fixes
* A note overlapped the result row - removed.
* The leading 0 of the result row was skipped - fixed.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): after moving the carry tick: all under -24 dB
* Loudness: `work/checks/final_video.txt`; 29.84 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 2.0, 4.0, 7.5, 9.4, 11.5, 13.5, 17.0, 19.0, 20.8, 22.0, 26.0, and the contact sheet.
* Open: not listened to by a human.
