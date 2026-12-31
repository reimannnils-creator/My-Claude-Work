# WORKLOG - 16 The birthday paradox

## 1. Idea & hook
Hook: the question as a title and people (colours) filling a room. One aha: 23 people are enough because pairs, not people, matter. Payoff: the people-vs-pairs bars (23 vs 253).

## 2. Facts & numbers
Computed in `scene.js` (`probMatch`, `pairsOf`) and checked offline:
```
n=22 47.57%  n=23 50.73% (253 pairs)  n=30 70.63%  n=50 97.037% (1225 pairs)  n=57 99.01%  n=70 99.916%  n=100 100.0%
```
(`python3` one-liner: product of (365-i)/365). `console.assert` in the scene checks 253 pairs and P(23) ~ 0.5073. The 23 birthdays on screen are seeded random numbers; the seed is chosen (loop over seeds) so that exactly ONE pair matches and the second member has index >= 17 - an illustration, not a statistical claim (about half of all rooms of 23 contain a match).

## 3. Script & timing
Cues: b1 0.50-4.63, b2 5.23-9.51, b3 10.11-18.19, b4 18.79-26.96, b5 27.56-32.34. Events hang on detected pauses (b2: strike-outs and the 23, b3: circle, pairs 0->253 between the pauses, match after the last pause, b4: curve markers keyed to the spoken numbers, b5: bars and follow).

## 4. Visual design
Scenes A-E cross-faded (0.5 s, scene A visible from frame 0). Colour = day of year (hue). 253 chords drawn in one path (no glow) for speed. Curve plotted for n=0..70 in 0.5 steps, drawn progressively so that it passes 23, 50 and 70 together with the spoken numbers. Labels placed away from the curve (checked in stills). Captions y=1190, content between y=250 and 1100.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>
./make.sh 16_math_birthday-paradox --stills 0.1,1.5,3.5,5.8,6.8,8.6,9.2,11.0,13.5,15.0,16.6,17.6,20.0,22.2,24.0,26.5,28.5,30.3,32.0 --out /tmp/s16
./make.sh 16_math_birthday-paradox
```

## 6. Problems & fixes
* The chart label "50 people" crossed the curve and the 70-guide -> moved above-left of its marker.
* Scene A faded in from black (first frame empty) -> scene starts at t=-1.

## 7. Final checks
* Masking: b1       loudest sfx vs voice:  -18.4 dB at   4.18s; b2       loudest sfx vs voice:  -14.3 dB at   8.32s; b3       loudest sfx vs voice:  -17.2 dB at  16.24s; b4       loudest sfx vs voice:  -13.1 dB at  21.83s; b5       loudest sfx vs voice:  -17.3 dB at  31.17s (all <= -9 dB).
* Loudness -14.6 LUFS, LRA 2.3 LU, true peak -1.7 dBFS; 33.666667 s, 1080x1920, 30 fps.
* Stills reviewed at 19 times (0.1 ... 32.0 s) and the contact sheet.
* Open: not listened to by a human; word times inside a line are estimated (events hang on detected pauses).
