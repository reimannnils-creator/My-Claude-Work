# WORKLOG - The Ulam spiral

## 1. Idea & hook
A tiny number doodle in the first second; the aha is the sudden order in the primes. Payoff: 40 primes in a row on one diagonal, broken only at n = 40 by 41 x 41.

## 2. Facts & numbers
Computed in `scene.js` (console.assert): sieve of Eratosthenes; the spiral coordinates; n^2 + n + 41 is prime for n = 0..39 and 40^2 + 40 + 41 = 1681 = 41 x 41 is not; all 40 values lie on the main diagonal of the spiral that starts at 41 (checked in code and in a separate Python test: positions (0,0), (1,1), (-1,-1), (2,2), ...). The six highlighted diagonals of the 1-centred spiral are chosen by their prime density (at least 25 cells long). The story of the 1963 doodle (Stanislaw Ulam, during a boring talk) is the commonly told account; the voice does not name him.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
u1: the numbers 1..49 follow every 0.07 s, the primes are circled after the second pause ("and started doodling"); u2: the big spiral grows during the first half, the primes light up during the second; u3: "random?" on the first sentence, the diagonals one by one after the pause; u4: the new spiral on the first words, the formula after 0.4 s, the 40 primes during the sentence, n = 40 just before its end; u5: the "?" on the first word; FOLLOW on "Follow for more".

## 4. Visual design
41 x 41 grid, cell 20 px, centre (540, 700) so the dots stay between y=290 and y=1110; primes are 13 px yellow dots, the rest tiny grey squares; diagonals as glowing coloured lines clipped to the grid; header at y=250 (small, 46 px); captions y=1190.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 28_math_ulam-spiral --stills <times> --out /tmp/s
./make.sh 28_math_ulam-spiral
```

## 6. Problems & fixes
* Diagonal lines first ran far outside the grid and over the header -> end points are clipped to the grid.
* Counter, start label and the n = 40 message overlapped at the bottom -> the counter is replaced by the n = 40 message, the start of the spiral is labelled "41" next to the first dot.
* Euler's polynomial does not form a single line on the spiral that starts at 1 (checked), which is why the second spiral starts at 41.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest effect under speech is -16.3 dB (u3), all others -19 dB or lower.
* Loudness: `work/checks/final_video.txt`; 27.18 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.9, 2.2, 3.6, 4.6, 6.5, 7.5, 8.5, 9.0, 10.8, 12.0, 12.6, 12.9, 13.2, 14.6, 15.8, 16.0, 17.0, 18.2, 18.3, 19.0, 19.2, 20.4, 22.5, 25.2 s, and the contact sheet.
* Open: not listened to by a human.
