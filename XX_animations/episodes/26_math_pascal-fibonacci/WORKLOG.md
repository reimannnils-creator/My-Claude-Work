# WORKLOG - Pascal's triangle hides the Fibonacci numbers

## 1. Idea & hook
A triangle of numbers builds from the first frame; the aha is the slanted sums matching Fibonacci. Payoff: the left-hand sums read exactly like the sequence from the earlier video (Ep. 21).

## 2. Facts & numbers
All numbers are computed in `scene.js` (console.assert): the triangle by addition, the slanted sums C(n-k, k) for n = 0..9 equal 1, 1, 2, 3, 5, 8, 13, 21, 34, 55 and each equals the sum of the previous two (the identity C(n-k, k) = C(n-1-k, k) + C(n-2-(k-1), k-1) behind it).

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
p1: the rows follow every 0.29 s, 3 + 3 = 6 appears after the pause; p3: the first seven slanted lines hang on the spoken numbers (0.34 s apart), the last three follow after the pause; p4: the three additions on the first part of the sentence, the general rule after the pause; FOLLOW on the last pause.

## 4. Visual design
Triangle with 88 px cell spacing and 66 px row spacing (y 400-1000); slanted lines at 55 % opacity under the numbers, numbers with a black outline so the lines do not strike them out; sums on the left edge; header at y=320 changing with the phase; pill at y=1075, captions y=1190.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 26_math_pascal-fibonacci --stills <times> --out /tmp/s
./make.sh 26_math_pascal-fibonacci
```

## 6. Problems & fixes
* Slanted lines struck through the digits -> lines at 55 % opacity and outlined digits.
* Typo in the first draft of scene.js (missing parenthesis) caught by the page error check.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest effect under speech is -13.3 dB (p4), all others -14.8 dB or lower.
* Loudness: `work/checks/final_video.txt`; 22.96 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.9, 2.0, 3.0, 3.8, 5.3, 8.0, 9.3, 10.8, 12.0, 13.0, 14.2, 16.0, 19.0, 21.0 s, and the contact sheet.
* Open: not listened to by a human.
