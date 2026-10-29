# WORKLOG - 1 + 1/2 + 1/4 + ... = 2

## 1. Idea & hook
A fraction sum with "= ?" in the first seconds, then a square that is cut in half again and again. Aha: the pieces fill the square exactly. Payoff: the staircase of partial sums that approaches 2.

## 2. Facts & numbers
Computed in `scene.js` (console.assert): the piece k has area 2^-k, the running sums are 1 - 2^-n (0.5, 0.75, 0.875, 0.9375 ... 0.99902 for n = 10), and the partial sums of 1 + 1/2 + 1/4 + ... are 2 - 2^-n (1.5, 1.75, 1.875, ...).

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
s1: each fraction appears with its words; s2: the square on "Take a square", piece 1 after the first pause, piece 2 after the second, piece 3 on "Then half again"; s3: pieces 4-10 every 0.28 s; "= 1" just before the end of s4; s5: the extra square on the first words, the pieces on "and one plus ...", "= 2" after the third pause; s6: the ten bars during "Infinitely many steps", the dashed line on "A finite answer", FOLLOW on the last pause.

## 4. Visual design
Square 600 px (centre 540 / 740) with alternating left/top cuts, labels only on the first three pieces; running sum under the square at y=1090; scene C with two 380 px squares (the extra "1" and the filled square) and a "+" between them; ten bars of 70 px height up to 520 px for the range 1..2; captions y=1190.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 27_math_halving-series --stills <times> --out /tmp/s
./make.sh 27_math_halving-series
```

## 6. Problems & fixes
* "+" collided with the squares in scene C -> squares moved apart.
* Bar labels and the explanation text collided with the dashed line -> only the first three bars are labelled, the sentence removed.
* "sum = 2" and the FOLLOW pill shared y=1100 -> the text fades out when the pill appears.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest effect under speech is -11.8 dB (s1), s4 -11.9 dB, the others -15 dB or lower.
* Loudness: `work/checks/final_video.txt`; 27.51 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 1.2, 2.4, 3.4, 4.3, 5.8, 6.8, 7.9, 9.2, 10.9, 12.4, 14.2, 15.4, 17.0, 18.3, 19.5, 21.0, 22.8, 23.8, 24.6, 25.6 s, and the contact sheet.
* Open: not listened to by a human.
