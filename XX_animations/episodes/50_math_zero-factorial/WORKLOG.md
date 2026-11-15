# WORKLOG - Math! Why is 0! = 1?

## 1. Idea & hook
A classic "looks wrong" fact - people argue about it in the comments.

## 2. Facts & numbers
n! / n = (n-1)!; 3! = 6 permutations (all six drawn); empty product = 1, empty sum = 0 (asserted in scene.js).

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
z2 has 11 detected pauses ("First: | walk | down. | ..."), the events use them; build_audio.py asserts the pause count.

## 4. Visual design
Math Bites style, black background, yellow / green / red / blue.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river (speed 0.97) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 50_math_zero-factorial --stills <times> --out /tmp/s
./make.sh 50_math_zero-factorial
```

## 6. Problems & fixes
* The "0! = 1 order" line sat too close to the captions - moved up.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest -9.5 dB (final ding, after the words)
* Loudness: `work/checks/final_video.txt`; 38.06 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 1.5, 4.0, 9.0, 16.5, 20.0, 24.0, 26.5, 29.0, 32.0, 34.0, 37.0, and the contact sheet.
* Open: not listened to by a human.
