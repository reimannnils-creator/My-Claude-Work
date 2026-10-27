# WORKLOG - 08_math_gauss-5050

## 1. Idea & hook
The previous version (number boxes with arcs) was judged "not interesting enough". New concept: every beat is a different, moving picture. First frame (t=0): yellow task "1 + 2 + 3 + ... + 100", a big green running sum, progress bar and a stopwatch; from 0.39 s the ticker adds 1, 3, 6, 10, 15 ... and speeds up (the slow way). Aha: two staircases (1..100 and 100..1) fit together into a 100 x 101 rectangle, so every column is 101 and the area 10100 is twice the sum. Punchline: 5050 counts up inside the half that was thrown away; then "your turn" 1..1000 -> 500500 and FOLLOW.

## 2. Facts & numbers
```
python3 -c "print(sum(range(1,101)), sum(range(1,1001)), 100*101, 100*101//2, 1000*1001, 1000*1001//2)"
5050 500500 10100 5050 1001000 500500
```
* 1 + ... + 100 = 5050 = 100 x 101 / 2; 1 + ... + 1000 = 500500 = 1000 x 1001 / 2.
* On screen every number is computed in `scene.js` (`SUMS[]` by running addition; the script throws if SUMS[100] != 5050, SUMS[1000] != 500500, 100*101 != 2*5050 or 1000*1001 != 2*500500). Ticker: n(t) = 2.2 tau + 0.9 tau^2 (tau = seconds from 0), tick times computed in `build_audio.py` (27 ticks, 0.39 s ... 4.39 s, so the ticker stops at n = 27, partial sum 378; shown pairs e.g. "351 + 27 = 378"). Stopwatch = n seconds (1 number per second), "1 min 40 s" = 100 s computed as floor(100/60) min 100 % 60 s.
* Column samples shown: k + (101 - k) for k = 1, 2, 3, 50, 99, 100, all = 101 (computed). Bars: yellow bar j has height j units, blue bar at column i has height 101 - i units after the flip.
* Illustrative, not facts: "3 s" on Gauss' stopwatch and "1 hour" clock (narration: "seconds", "a quiet hour"). The anecdote itself is well known, probably embellished (see script.md).

## 3. Script & timing
Sequence: open 0.9 s, h1..h5, gaps 0.6 s (h5 end gap 1.3 s). Total 35.30 s. Voice lines 3.76 / 5.88 / 5.43 / 6.35 / 9.46 s (voice_lines.json). Detected pauses (absolute s, from timeline.json): h1 [2.68-3.20]; h2 [7.06-7.32] [8.44-8.90]; h3 [12.21-12.52] [14.48-14.90]; h4 [19.93-20.36] [22.27-22.64]; h5 [25.36-25.71] [26.76-27.27] [30.27-30.72] [32.45-32.87].
Events hang on pauses (exact) or on word times inside a line that are ESTIMATED from the 10 ms RMS envelope of the voice (dips between words) - estimated, not measured with a forced aligner:
* h1: ticker 0 -> 4.39 s; red "all 100 numbers" at speech end + 0.06 (4.32, shown 4.44).
* h2: teacher 5.52, pupils from 5.77 (0.08 s apart), clock sweeps 7.35 -> 8.38 ("hoping for a quiet hour", pause 1 end + 0.03 ... pause 2 start - 0.06), "1 hour" 8.45; Gauss label 9.80, stopwatch 10.12 -> 10.75 (stops at the end of "seconds"), "answer: ?" 10.90.
* h3: "GAUSS'S TRICK" 11.76; yellow staircase from 12.55 (pause 1 end, "write the numbers"), blue copy 13.40 ("the second row"), flip 14.20 -> 14.90 ("backwards"), drop 14.90 (pause 2 end, "Every column"), sweep 15.45 -> 16.20, samples 6, big 101 at 16.15 ("one hundred one"), ding at speech end + 0.05.
* h4: stretch 17.70 -> 18.60, "100" bracket 17.75, "101" bracket 18.20, "= 10100" 18.76 ("ten thousand"), labels 20.55 / 21.01, "2 x sum" 21.45, half 21.75, "10100 / 2" 21.95, 5050 counts up from 22.69 (pause 2 end = "five thousand fifty") over 0.7 s, ding after speech end.
* h5: "YOUR TURN" 24.65, countdown 3-2-1 at 25.30 / 25.92 / 26.54 (0.62 s each), "1 + ... + 1000" 25.71 (pause 1 end), "1000" 27.40, "x" 28.25, "1001" 28.55, "1001000" 29.40, "/ 2 =" 29.65, 500500 counts up from 30.79 (pause 3 end) over 1.3 s, FOLLOW 32.87 (pause 4 end).

## 4. Visual design
Black, yellow #FFD60A, light green #7CFF6B, red #FF3B30, blue #3EA6FF (white for neutral text). Brand tags y=96 / 146 (`MATH BITES #6`), captions y=1190 size 64, all content between y=263 and y=1090, text >= 44 px.
* Task title y=300 (74 px) from t=0 to 11.7. A: addition line y=440 (70 px mono, blue), big running sum y=615 (230 px mono, green), progress bar y=800, "n of 100" y=862, stopwatch y=985 (120 px), label y=1075 (red after "take you").
* B1: clock left (centre 250/660, r 140), teacher (yellow head and shoulders, y=430) and 4 x 4 pupils (blue, y 640-955, x 640-910), labels teacher y=572, class y=1075, "1 hour" y=880. B2: "GAUSS, age 9" y=410, stopwatch (centre 540/655, r 150, 10 s dial), reading y=868, "answer: ?" y=1015.
* C/D: 100 columns, pitch 7 px, bar width 6 px, x 190-890. Row stage: yellow baseline y=700 (unit 3.5 px), blue baseline y=1090. Yellow bars drop onto the blue partner (column j: yellow j, blue 101 - j) -> rectangle y 737-1090. Heading y=290 (84 px), sample line y=440 (62 px), big 101 y=615 (230 px). In h4 the rectangle stretches to unit 6.5 px (y 429-1085), top bracket y=408 with "100" y=366, right bracket x=908 with "101", heading y=290 (72 px mono), half labels y=560 / 985, 5050 at (385, 965) 170 px in the thrown-away blue half (blue fades to 12 %).
* E: "YOUR TURN" y=290, task y=410, countdown ring + digit (centre 540/740), formula y=540 (112 px), "1001000 / 2 =" y=660 (76 px), result y=840 (200 px mono), FOLLOW pill y=1040.
* Why: every beat has its own moving picture (ticker, clock, stopwatch, staircases that physically fit together, sweep, count-up); no flashing (sweep is a soft green wave).

## 5. Build steps
```
cd /home/user/My-Claude-Work/XX_animations
./make.sh 08_math_gauss-5050 --stills 0.3,1.5,3.0,4.0,4.6,6.0,7.0,8.0,8.6,9.6,10.5,10.9 --out <scratch>/s1
./make.sh 08_math_gauss-5050 --stills 12.0,13.0,13.9,14.5,15.0,15.7,16.0,16.5,17.2,18.0,18.9,19.8 --out <scratch>/s2
./make.sh 08_math_gauss-5050 --stills 20.6,21.2,21.6,22.0,22.4,22.9,23.2,23.8,24.5,25.0,25.5,26.2,27.0,27.8,28.8,29.6,30.2,31.0,31.8,33.0 --out <scratch>/s3
./make.sh 08_math_gauss-5050 --stills 0.0,5.1,11.3,11.9,17.45,23.7,24.2,32.0,33.4,34.6 --out <scratch>/s4
python3 pipeline/contact_sheet.py <scratch>/s3 <scratch>/s3.png 5 430
./make.sh 08_math_gauss-5050 --stills 4.2,4.41,4.6 --out <scratch>/s6     # after the label fix
./make.sh 08_math_gauss-5050          # final full build (run last)
```

## 6. Problems & fixes
* Teacher label "teacher" overlapped the teacher's shoulders (t=6-8) -> label moved from y=540 to y=572.
* The "101" ring (max radius 260) crossed the sample line "100 + 1 = 101" (t=16.5) -> radius 150.
* 5050 in the blue half touched the yellow diagonal and stuck out left of the rectangle (t=23.7) -> 170 px, centre (385, 965).
* FOLLOW pill sat 30 px below the 500500 digits (t=33) -> formula lines and result moved up 20-40 px (result y=840), ring radius 300.
* t=0: the title was invisible in the first frame (fade-in started at 0) and the ticker showed 0 for 0.5 s -> title window starts at -0.1 s, ticker starts at 0.0 (first tick 0.39 s).
* t=4.41: "at 1 number per second" and the red "all 100 numbers" label were superimposed -> the old label fades out before the red one pops (0.12 s later).
* Flip of the blue row (t=14.5): bars cross each other and form a narrow slab for about 0.3 s (the row label is partly covered) - accepted as a transition.
* Loudness: the first full build gave -14.8 LUFS but a true peak of +1.5 dBFS in the mp4 (mastered file -1.9 dBFS; the AAC encoder overshoot by ~3.4 dB on the dense, loud voice) -> `build_audio.py` applies `alimiter=limit=0.6:attack=3:release=40,volume=1.5dB` to the mastered mix: -14.1 LUFS, true peak -2.7 dBFS in the mp4. No pipeline file was changed.
* First masking check passed at once (worst -11.2 dB: the "1 hour" ding tail into "Nine"); thud/noise effects were avoided (low `sfx_pop` instead of `sfx_thud`).

## 7. Final checks
Masking (loudest effect vs voice inside each line, after ducking, DUCK_SFX 0.9, SFX_LEVEL 0.3): h1 -28.4, h2 -11.2, h3 -16.8, h4 -20.2, h5 -15.5 dB (worst -11.2). Duration 35.30 s, 1080x1920, 30 fps, h264 + aac. Loudness -14.1 LUFS (LRA 2.1 LU), true peak -2.7 dBFS (`work/checks/final_video.txt`). Stills reviewed: 0.0, 0.3, 0.5, 1.5, 3.0, 4.0, 4.2, 4.41, 4.6, 5.1, 6.0, 7.0, 8.0, 8.6, 9.6, 10.5, 10.9, 11.3, 11.9, 12.0, 13.0, 13.9, 14.5, 15.0, 15.7, 16.0, 16.5, 17.2, 17.45, 18.0, 18.9, 19.8, 20.6, 21.2, 21.6, 22.0, 22.4, 22.9, 23.2, 23.7, 23.8, 24.2, 24.5, 25.0, 25.5, 26.2, 27.0, 27.8, 28.8, 29.6, 30.2, 31.0, 31.8, 32.0, 33.0, 33.4, 34.6 s, plus the 12-frame contact sheet of the final build. Open points: word times inside lines are estimated (not force-aligned); "3 s" / "1 hour" are illustrative; text is small-ish on the 100 + ... + 2 + 1 labels (44 px); the clip is not played back on a phone; sound was checked only by the masking report and loudness numbers (not listened to); the area y 1100-1190 is intentionally empty (Shorts UI).
