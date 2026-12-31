# WORKLOG - 17 The Koch snowflake

## 1. Idea & hook
Hook: the finished snowflake at frame 0 melts into a triangle (the title says what we are building). Aha: infinite border, finite area. Payoff: the circle that closes around it and "border: infinity / area: 1.6 x".

## 2. Facts & numbers
Measured from the generated polygons (`STATS` in `scene.js`), compared with the formulas by `console.assert`; the same numbers printed by a headless run:
```
area ratio  n=0..6: 1, 1.33333, 1.48148, 1.54733, 1.57659, 1.58960, 1.59538   (formula 1 + 0.6 (1 - (4/9)^n))
border ratio n=0..6: 1, 1.33333, 1.77778, 2.37037, 3.16049, 4.21399, 5.61866  ((4/3)^n)
enclosing circle radius at step 6 = 323.316 = circumradius of the first triangle (323.316)
(4/3)^30 = 5604.3 -> border 3 x (4/3)^30 = 16,799 sides; (4/3)^100 = 3.1e12
```
Statements in the voice: "more than five thousand times" (5,604), "never exceeds one point six" (limit 1.6, step 6 already 1.595), "fits inside a circle" (measured).

## 3. Script & timing
Cues: c1 0.50-6.86, c2 7.46-12.52, c3 13.12-19.11, c4 19.71-27.47, c5 28.07-31.27. Events on detected pauses (thirds after the first pause, bumps after the second, steps 2-4 during "Repeat that...", steps 5-6 after the pause, counter 0..30 until the pause in c3, area growth between the pauses of c4, circle after the last pause, follow after the pause in c5).

## 4. Visual design
Koch construction by recursive subdivision with the outward normal fixed by the clockwise winding (the first draft used the centroid test, which fails near tips). Growing bumps: only the newest level scales from 0 to 1. Scenes A/B drawn at 0.85 scale around y=625 so the snowflake clears the header, scene D at 0.84, E at 0.72. Captions y=1190, content between y=250 and 1100.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>
./make.sh 17_math_koch-snowflake --stills 0.1,0.8,1.5,3.6,5.0,10.5,17.8,22.5,26.0,31.0 --out /tmp/s17
./make.sh 17_math_koch-snowflake
```

## 6. Problems & fixes
* c3: ding and pop sat on the voice (-5.8 dB) -> moved into the pause after "at the start,".
* Labels collided with the bottom spike of the snowflake (scene B) and with the FOLLOW pill (scene E) -> snowflake scaled/moved, labels shifted.
* The "infinity" overlapped the ratio number in scene C -> number shrinks and moves above.
* Frame 0 was empty -> melting snowflake hook.

## 7. Final checks
* Masking: c1       loudest sfx vs voice:  -19.0 dB at   4.52s; c2       loudest sfx vs voice:  -20.3 dB at   7.67s; c3       loudest sfx vs voice:  -23.4 dB at  17.59s; c4       loudest sfx vs voice:  -22.5 dB at  25.40s; c5       loudest sfx vs voice:  -18.2 dB at  30.31s (all <= -9 dB).
* Loudness -14.4 LUFS, LRA 1.9 LU, true peak -1.8 dBFS; 32.600000 s, 1080x1920, 30 fps.
* Stills reviewed at 20 times (0.2 ... 31.0 s) and the contact sheet.
* Open: not listened to by a human; word times inside a line are estimated.
