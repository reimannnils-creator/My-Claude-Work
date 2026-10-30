# WORKLOG - The biggest number with three nines

## 1. Idea & hook
Three huge nines and a question in the first second; the ladder of ever larger answers is the payoff, ending with the digit counter.

## 2. Facts & numbers
In `scene.js` (console.assert): 999 < 99^9 < 9^99 (BigInt, exact: 99^9 = 913,517,247,483,640,899 with 18 digits, 9^99 with 95 digits, leading digits 2.95), and for 9^(9^9) = 9^387,420,489 the digit count floor(387,420,489 x log10(9)) + 1 = 369,693,100 and the mantissa 10^frac = 4.28 (double precision is enough for these two quantities). Powers are read right-associatively (9^(9^9)), as usual.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
n1: the three nines pop in, "+" and "x" are crossed out after the first pause, the exponent example after the second; n2: row 1; n3: row 2 on the first words, its value after the pause; n4: row 3, then 2.95 x 10^94 and "95 digits" after the pause; n5: the tower on the first words, 9^9 = 387,420,489 about two seconds later, the digit counter after the pause; n6: "same three nines" label, FOLLOW on the last pause.

## 4. Visual design
Rows at y = 430 / 610 / 790 / 990, expressions in 110 px monospace with real superscripts (three levels for the tower), values right aligned (34-44 px), bars up to 800 px for log10(digits + 1); ring on the final digit count; captions y=1190.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 34_math_three-nines --stills <times> --out /tmp/s
./make.sh 34_math_three-nines
```

## 6. Problems & fixes
* The second-level exponent of the tower overlapped the bar of the row above -> larger row spacing and bigger superscripts.
* "same three nines" collided with the FOLLOW pill -> the label fades out when the pill appears.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest effect under speech is -11.3 dB (n5), n1 -11.9 dB, all others -18 dB or lower.
* Loudness: `work/checks/final_video.txt`; 33.49 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.9, 1.6, 4.0, 5.6, 6.2, 8.0, 11.0, 13.8, 16.2, 18.6, 21.0, 22.8, 24.9, 26.0, 27.9, 28.4, 29.5, 29.8, 31.0, 32.5 s, and the contact sheet.
* Open: not listened to by a human.
