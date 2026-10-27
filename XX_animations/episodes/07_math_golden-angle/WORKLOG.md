# WORKLOG - 07_math_golden-angle

## 1. Idea & hook
Second version, built after the first one was judged "far too complicated". Now: ONE flower and ONE number. First frame (t=0): the yellow number "137.5 deg" and a sunflower of 380 dots that is already visible and keeps growing seed by seed to 700 while the voice asks "Why does a sunflower look so perfect?". Aha: the angle between seeds decides everything: a quarter turn (90 deg) gives four lines with gaps, 137.5 deg fills every gap. Punchline: "the golden angle", FOLLOW. No formulas, no phi, no Fibonacci, no other fixed angles (the numbers shown while gliding are just the sweep).

## 2. Facts & numbers
Golden angle and the two flowers, all computed (not typed in):
```
python3 -c "import math; p=(1+5**.5)/2; print(360/p**2, 360*(1-1/p), 360*(3-math.sqrt(5))/2)"
137.50776405003785 137.50776405003788 137.50776405003785
python3 -c "<check below>"   # distinct directions and largest empty angle among the outer 100 of 700 seeds
90 distinct directions (n=1..700): 4 | largest empty angle among the outer 100 seeds: 90.0 deg
137.5078 distinct directions (n=1..700): 700 | largest empty angle among the outer 100 seeds: 4.7 deg
```
(check = for a in (90, golden): sorted (n*a)%360 for n=601..700, largest difference; and the set of (n*a)%360 for n=1..700.) The scene uses GOLD = 360/phi^2 in JavaScript, seed n at radius c*sqrt(n) (c = 330/sqrt(700) = 12.47 px) and angle -90 deg + n*alpha. The demo (seeds 1..8 at 90 deg) is the same flower zoomed 8.0x (seed 1 is 100 px from the centre, seed 8 is 283 px). Number on screen during the g3 sweep = the alpha used for drawing (one decimal).

## 3. Script & timing
open 0.3 s, g1 2.32 s, g2 6.92 s, g3 4.55 s, g4 4.18 s, gaps 0.5 s (last 1.3 s) -> total 21.07 s. Detected pauses (relative to line start): g1 [1.85-1.94]; g2 [2.22-2.63] [3.70-3.83]; g3 [2.49-2.60] [3.43-3.55] [4.13-4.23]; g4 [1.46-1.85] [2.68-3.18].
Events (s, from `timeline.json`): flower grows 0-2.5; g2 start 3.12 flower folds in, label turns 90 (red) at 3.57; seeds 1..8 placed from 3.77, 0.22 s apart ("Each new seed turns by the same angle"); zoom-out at the end of the first sentence (pause end 5.75, 1.05 s); flower regrows 6.55-8.42 (4 arms complete about "four lines"); "gaps" + red wedges 9.07; g3 sweep 10.89 -> 13.03 (end = start of the pause after "degrees"); green number + "no gaps" 13.15; g4: number moves/grows 15.64, title 16.34 ("golden angle"), nature 17.44, FOLLOW 18.77 (pause end).
Word times are ESTIMATED: events hang on detected pauses; "four lines" (regrow end 8.42) and "big gaps" (9.07) are estimated from character counts inside the last phrase of g2 (no pause is detected there); "golden" (title 16.34) is estimated. Everything else is on a pause or on a line start.

## 4. Visual design
Black background, brand tags y=96 / y=146 ("MATH BITES #5"). Number (size 116 bold, glow) y=298: yellow 137.5, red 90 and during the sweep, green at 137.5, yellow in the end (grows to 170 at y=452). Row label y=394, size 50-62: "turn per seed" (white) -> "gaps" (red) -> "no gaps" (green). Flower centre (540, 760), outer radius 330 (y 430-1090), 700 seeds, seed radius 7 px (yellow, no glow). Demo: dots radius 30 with numbers (size 44, black), blue arc (radius 70) with arrow head for the last turn. Red dashed wedges mark the four empty gaps at 90 deg. g4: flower scaled 0.78, centre y=822, dims to 15 % when the FOLLOW pill (y=830) appears; title "the golden angle" y=288 (size 76). Captions y=1190, size 64 (flower ends y=1090, so nothing collides). Only yellow, green, red, blue, white.
The g3 sweep moves the outer seeds more than a full turn per frame (alpha changes 0.5-1.7 deg per frame, times n up to 700), so single frames alternate between dense swirls and sparse arm patterns (looked like flashing). The sweep frames are therefore drawn as the weighted sum of the last 5 frames (weights .34 .26 .20 .12 .08, additive blend), which gives a calm shimmering swirl; the last frames (angle constant) are the crisp 137.5 flower. The easing of the sweep is 1-(1-k)^2.2 (fast start, soft landing).

## 5. Build steps
```
cd /home/user/My-Claude-Work/XX_animations
./make.sh 07_math_golden-angle --stills 0,0.8,1.8,3.3,4.3,5.3,6.0,6.6,7.5,9.8 --out <scratch>/s1
./make.sh 07_math_golden-angle --stills 10.5,10.95,11.1,11.2,11.5,11.9,12.3,12.7,13.1,13.6,14.3,16.3,17.6,19.0,19.8 --out <scratch>/s2
./make.sh 07_math_golden-angle --stills 10.95,10.983,11.017,11.05,12.0,12.033,12.067,17.6,18.9 --out <scratch>/s3   # adjacent frames of the sweep
./make.sh 07_math_golden-angle --stills 10.95,...,13.0 --out <scratch>/s4                                      # after the temporal blend
./make.sh 07_math_golden-angle --stills 0,3.3,3.6,4.3,5.0,5.9,6.4,6.9,7.4,8.0,8.5,9.3,9.9,10.4 --out <scratch>/s5
./make.sh 07_math_golden-angle --stills 3.9,4.5,5.3,5.9,6.2 --out <scratch>/s6                                  # demo size
python3 pipeline/contact_sheet.py <scratch>/sN <scratch>/sN.png 5 330
./make.sh 07_math_golden-angle     # final full build, last
```

## 6. Problems & fixes
* First build: hook ding at 0.1 s sat on the first word -> masking g1 -10.3 dB -> ding moved to 0.0 s, gain 0.35 (now -18.6 dB).
* Zoom-out at 6.0 s: the regrowing arms were drawn at demo zoom (thick bars across the screen, overlapping the number) -> regrowth starts only when the zoom-out is nearly done (pause end + 0.8 s).
* Number "90 deg" and the row label touched, the red "gaps" overlapped the number glow -> number y=298 size 116, row y=394.
* Demo too small, then seed 8 touched the row label -> seed 1 at 100 px (seed 8 at 283 px), arc radius 70.
* g3 sweep flashed (frame to frame dense swirl / sparse arms, see 4) -> 5-frame temporal blend; red wedges faded out within 0.2 s of the sweep start (they looked muddy over the swirl).
* Number turned green at 13.03 but the label still said "gaps" for 1 s -> both switch together at 13.15 (before the words "fill every gap", on purpose: the picture is already perfect).
* g4: title touched the big number -> number y=452, title y=288, flower smaller and lower.
* At 90 deg the picture is a thin cross (arms 14 px wide) with big empty wedges. That is the true picture of 700 seeds at 90 deg; it is plain but clear, so it was left as is.

## 7. Final checks
Masking (every line, after ducking): g1 -18.6, g2 -13.5, g3 -14.7, g4 -20.4 dB (worst -13.5, limit -9, aim -10). Duration 21.10 s (timeline 21.07 s), 1080x1920, 30 fps, h264 + aac. Loudness -14.4 LUFS, LRA 2.1 LU, true peak -1.7 dBFS. Stills reviewed (preview builds): 0, 0.8, 1.8, 3.3, 3.6, 3.9, 4.3, 4.5, 5.0, 5.3, 5.9, 6.0, 6.2, 6.4, 6.6, 6.9, 7.4, 7.5, 8.0, 8.5, 9.3, 9.8, 9.9, 10.4, 10.5, 10.95, 10.983, 11.017, 11.05, 11.1, 11.2, 11.5, 11.9, 12.0, 12.033, 12.067, 12.3, 12.5, 12.7, 13.0, 13.1, 13.6, 14.3, 16.3, 17.6, 18.9, 19.0, 19.8 s; final contact sheet (12 frames, 0.88 ... 20.19 s) opened. Open points: word times for "four lines", "big gaps" and "golden" are estimates; not played back on a real phone; the audio was not listened to (only measured); the sweep blur is a deliberate deviation from "pure" frames; the first frame shows the flower at 380 of 700 seeds (growth in progress, not a title card).
