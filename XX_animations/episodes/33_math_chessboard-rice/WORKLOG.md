# WORKLOG - Math! 2^64 - 1 grains of rice

## 1. Idea & hook
The title shows the huge number; the board fills in seconds with a visible acceleration. Payoff: the same doubling as in the paper-folding video, but with a number everybody can picture (rice).

## 2. Facts & numbers
Exact BigInt arithmetic in `scene.js` (console.assert): square 64 holds 2^63 = 9,223,372,036,854,775,808 grains, the total is 2^64 - 1 = 18,446,744,073,709,551,615. The mass and years are estimates from stated assumptions (25 mg per grain, 520 million tonnes per year; the voice says only "hundreds of years"): 18.4 x 10^18 x 25 mg = about 461 billion tonnes, divided by 520 million = 886.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
r1: the board appears with the first words, squares 1, 2, 4 on "first", "second", "third"; the cascade for squares 4..64 runs from the end of r1 until the middle of r3 with accelerating pace; the last square flashes on "The last square"; the formula after the first pause of r4, the typed-out total after the second; mass and years inside r5; FOLLOW on the last pause.

## 4. Visual design
Board of 80 px cells (640 px) at y 370-1010, squares coloured by quarter (blue 1-16, green 17-32, yellow 33-48, red 49-64), counter lines at y=1058 / 1104, captions y=1190; the 26-character total in 48 px monospace.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 33_math_chessboard-rice --stills <times> --out /tmp/s
./make.sh 33_math_chessboard-rice
```

## 6. Problems & fixes
* Counter text collided with the captions -> smaller board (80 px) and counter at y=1058 / 1104.
* The harvest sentence overflowed -> two lines at 40 px.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest effect under speech is -16.9 dB (r1), all others -19.5 dB or lower.
* Loudness: `work/checks/final_video.txt`; 26.20 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.9, 3.4, 5.0, 5.9, 7.5, 8.5, 9.6, 10.5, 12.0, 13.9, 14.5, 15.5, 16.5, 17.6, 19.2, 20.4, 21.2, 23.0, 24.5 s, and the contact sheet.
* Open: not listened to by a human.
