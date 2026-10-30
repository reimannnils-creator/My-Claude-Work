# WORKLOG - Math! 1/3 + 1/3 + 1/3 = 0.9999?

## 1. Idea & hook
The title is the first frame: an addition that looks wrong. Aha: the 3s (and 9s) never end. Payoff: the shrinking red bars and "0.999... = 1".

## 2. Facts & numbers
Computed in `scene.js` (console.assert, exact BigInt arithmetic): in the long division every step is 10 = 3 x 3 + 1 (nine rows shown); for n = 1..5 the truncated product 0.33..3 x 3 is 0.99..9 and 1 minus it is exactly 1/10^n.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
t1: the pies pop in while the sentence is spoken, "= 1" after the pause; t2: the three addends on "write it as decimals", the sum digits after the micro pause, "= 1 ?" on the last words; t3: first the title line, the nine rows during the second sentence; t4: row 1 on "falls short", row 2 on "one tenth", row 3 on "one hundredth", rows 4 and 5 before the end; t5: endless nines on the first words, "= 1" after the pause; FOLLOW on the last line.

## 4. Visual design
Black background, yellow / green / red / blue; pies r = 105 (merged pie r = 130); monospace column addition (92 px); division table 44 px; truncated rows 56 px with red gap bars (700 px = 1.0); header y=320; captions y=1190.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 31_math_third-times-three --stills <times> --out /tmp/s
./make.sh 31_math_third-times-three
```

## 6. Problems & fixes
* The truncated rows were too small in the first draft -> 56 px text and more spacing.
* The merged pie wedges are rotated differently on purpose so that the three thirds fit together into one circle.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest effect under speech is -18.6 dB (t4), all others -19 dB or lower.
* Loudness: `work/checks/final_video.txt`; 26.67 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.9, 2.0, 3.3, 5.0, 6.2, 7.4, 8.1, 9.8, 11.0, 12.6, 14.5, 16.2, 17.2, 18.0, 20.0, 22.0, 23.0, 25.0 s, and the contact sheet.
* Open: not listened to by a human.
