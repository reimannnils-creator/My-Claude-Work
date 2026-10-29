# WORKLOG - Is 0.999... equal to 1?

## 1. Idea & hook
The very first frames pile up nines and ask the question the comment section always argues about. One aha: three different ways to see that there is nothing between 0.999... and 1. Punchline: two ways to write one.

## 2. Facts & numbers
In `scene.js` (console.assert, exact integer arithmetic with BigInt for the gaps): long division gives 1/3 = 0.33333333..., 3 x each digit = 9 with no carries, the place-by-place difference of 10x and x is 0 in every place, and for n = 1..5 the number 1 - 0.99..9 (n nines) is exactly 1/10^n.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
n2 and n3 hang every line on the detected pauses (e.g. "One third is ..." after "Proof one."; "Ten x ..." after "Call it x."; the cancelling cascade runs from the end of "Subtract x" to the pause before "Nine x equals nine"). n4: "a gap?" after the second pause, the table rows (0.3 s each) after the third, "gap = 0" after the fourth.

## 4. Visual design
Black background, yellow / green / red / blue; header y=320; monospace rows with per-character colour (cw = 0.602 x size) so decimals align; captions y=1190; content between y=420 and y=1100.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 23_math_zero-point-nine-repeating --stills <times> --out /tmp/s
./make.sh 23_math_zero-point-nine-repeating
```

## 6. Problems & fixes
* The x3 label overlapped the arrow -> arrows at x=240 / 700, label at x=420.
* Ring around "x = 1" overlapped the row above -> radius 150.
* In proof 3 the 0.999... label collided with the label of 1 and the last table row with the conclusion -> label shifted left, rows start higher (y=790, step 58).

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest effect under speech is -11.3 dB (n5), n3 -11.5 dB, the others -15 dB or lower.
* Loudness: `work/checks/final_video.txt`; 37.64 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.9, 1.8, 3.4, 6, 8.6, 10.2, 12.4, 13.2, 16.2, 17.5, 19.4, 20.6, 22.6, 24.2, 24.4, 26.9, 28.4, 30.4, 32.2, 32.4, 35, 36.6 s, and the contact sheet.
* Open: not listened to by a human.
