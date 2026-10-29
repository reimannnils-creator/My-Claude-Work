# WORKLOG - Fibonacci and the golden ratio

## 1. Idea & hook
A growing row of numbers from the first frame (1, 1, 2 ...), each new number lights the two it came from. One aha: one addition rule produces the spiral, the ratio 1.618 and the sunflower. Punchline: the rule fits on one line.

## 2. Facts & numbers
All numbers are computed in `scene.js` (console.assert): F(11) = 89, phi = (1 + sqrt 5)/2 = 1.6180339887, golden angle = 360 (1 - 1/phi) = 137.5077640 degrees. The tiling and the spiral are derived from the numbers (placement up/left/down/right; each arc starts where the previous ended, centre on the line through the previous centre and end point; the first centre/turn is found by trial and all centres are verified to be corners of their squares). Seeds: angle i x golden angle, radius R sqrt((i+0.5)/N), N = 520; the 21 and 34 spirals are the residue classes i mod 21 and i mod 34 (checked visually in stills).

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
f1 pauses after "two" and "three" carry the first formulas; the later boxes follow every 0.3 s. f2: squares during the first half, the spiral starts after the pause. f3: ratios appear at the spoken steps, phi line after the second pause, phi after "...six one eight". f4: highlights hang on the pauses after "spirals", "one way" and "the other".

## 4. Visual design
Black background, yellow / green / red / blue; header y=320, content 400-1090, captions y=1190. Boxes 124 px (two rows), squares u = 22 px (scene B) / 15 px (scene E), chart 770x480 px, sunflower radius 330 px.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 21_math_fibonacci-golden-ratio --stills <times> --out /tmp/s
./make.sh 21_math_fibonacci-golden-ratio
```

## 6. Problems & fixes
* First sunflower used radius 400 and overlapped the header and labels -> radius 330, labels at y=1085.
* "THE GOLDEN RATIO" label overlapped the phi value -> moved to y=472 (phi at y=412).
* The closing spiral was too small -> u = 15.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest effect under speech is -10.3 dB (f3), all others below -19 dB.
* Loudness: `work/checks/final_video.txt`; 30.16 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.3, 1.5, 2.8, 4.9, 6.4, 7.5, 8.6, 9.3, 9.8, 11, 12.8, 14.4, 16.2, 16.5, 16.9, 19, 20.4, 21, 21.3, 22.5, 23.8, 26, 26.8, 28.5 s, and the contact sheet.
* Open: not listened to by a human.
