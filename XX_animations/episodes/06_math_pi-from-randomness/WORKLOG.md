# WORKLOG - 06_math_pi-from-randomness

## 1. Idea & hook
First frame: yellow "pi = ?" with "with random darts". Aha: counting random darts gives pi (4 x inside / all). Punchline: our 20000 darts give 3.1390, true value 3.1416, "Pi, from pure luck. Follow for more." with the FOLLOW pill.

## 2. Facts & numbers
Seeds were scanned with the engine's own `rng(seed)` (copied function, same output), x = rng(), y = rng() per dart, inside if x*x+y*y < 1:
```
node scratch/seed.js   # seeds 1..40, columns: estimate at N=10, 100, 1000, 20000
1 2.8000 3.2800 3.1880 3.1508 | 2 3.6000 3.2400 3.0960 3.1566 | ... | 9 3.6000 3.0400 3.1680 3.1390 OK | 20 ... 3.1378 OK | 21 ... 3.1446 OK | 34 ... 3.1402 OK
```
Acceptance rule: |est(20000) - pi| < 0.0042 (so it rounds to 3.14), est(10) at least 0.25 away from pi (visibly rough), est(1000) within 0.06 but not exact. Four of 40 seeds passed (9, 20, 21, 34); I took the first, **seed 9**: N=10: k=9, 3.6000; N=1000: 3.1680; N=20000: k=15695, 4*15695/20000 = 3.1390. This is a demonstration: the typical error at N=20000 is +-0.012 (4*sqrt(0.785*0.215/20000) = 0.0116), so a seed was chosen so that the narration "very close to three point one four" is true. The digits on screen are the real computed ones. Fraction check: 15695/20000 = 0.78475 vs pi/4 = 0.78540 (shown to 5 digits).

## 3. Script & timing
Sequence: open 0.9 s pause, z1..z6 with 0.6 s gaps (z6 gap 1.3). Total 35.11 s. Detected pauses (seconds relative to line start, from `timeline.json`):
z1 [2.53-2.96]; z2 [1.98-2.37] [3.27-3.45]; z3 [2.09-2.37] [3.67-3.76]; z4 [0.56-0.65] [0.81-0.97] [1.82-2.23] [3.75-4.14]; z5 [0.68-1.21] [4.29-4.73]; z6 [1.22-1.43].
Events: darts start at the end of z2 pause 0 (7.68 s, "Now throw darts"), one every 0.7 s until 10; "inside" z3+1.2 s; "/ N" end of z3 pause 0; "4 x" end of z3 pause 1; result 1 s later; "ten" = z4 pause 0 start (17.05 s); z4 is one long line, so the word times inside it are proportional (from a 20 ms RMS envelope of z4.mp3): "A thousand" starts at pause 2 end (2.23 s) -> N = 1000 at +0.72 s; "Twenty thousand" starts at pause 3 end (4.14 s) -> N = 20000 at +0.95 s. N(t) between milestones is log-interpolated (ease in-out). z5: shade at pause 0 end, "find" at pause 1 end. z6: pi at +0.05, values +0.55, FOLLOW at pause end.

## 4. Visual design
Square x 40-770, y 370-1100 (730 px), arc blue, inside darts light green, outside red (round dots up to 300 darts, 2.6-14 px rects otherwise, size = f(log N)). Readout y=268 (darts N | inside k) and y=330 ("4 x k / N = est", monospace so digits do not jump). Right column x 810-1040: convergence plot (y 410-700, log N axis 5..20000, yellow curve, dashed green line at pi, y range 2.6-3.7) and the three milestone estimates. z5: darts dim, quarter circle shaded blue, text in the top zone and numbers in the right column. z6: everything fades, big pi, yellow vs green numbers, FOLLOW at y=1010. Captions y=1190 size 64. Brand tags y=96 / 146.

## 5. Build steps
```
cd /home/user/My-Claude-Work/XX_animations
node /tmp/.../seed.js                                   # seed scan (scratch)
./make.sh 06_math_pi-from-randomness --stills 0,2,4,7,9,12,15,17.8,19.2,21,23.5,26,28,30,32.5,34 --out /tmp/x/a
python3 pipeline/contact_sheet.py /tmp/x/a /tmp/x/a.png 6 330
./make.sh 06_math_pi-from-randomness --stills 22.5,28.5 --out /tmp/x/a2
./make.sh 06_math_pi-from-randomness                    # full build (run several times, last one is final)
```

## 6. Problems & fixes
* Masking: first mix had z3 at -9.5 dB (ding at the very end of the line) -> ding moved to `speech end + 0.15 s` (-14.4 dB).
* Title text "with random darts" crossed the right edge of the square in the hook -> square outline now fades in only with z2 (`show(t, E.square)`), the title card is clean.
* Fraction rounded to 0.7847 (0.78475 in floating point) -> shown with 5 decimals.
* Axis label "darts" collided with the first milestone label -> removed, tick labels 10 / 1k / 20k are enough; milestone rows moved to y=790+100i.
* Running `./make.sh ... --stills` also re-runs build_audio.py and leaves a stray `audio/mix.wav`; the final full build was therefore run last so that flac, manifest and mp4 are consistent.

## 7. Final checks
Masking (dB, loudest effect vs voice): z1 -22.6, z2 -13.9, z3 -14.4, z4 -15.0, z5 -18.2, z6 -29.0 (worst -13.9, limit -9). Duration 35.13 s, 1080x1920, 30 fps. Loudness -14.5 LUFS, LRA 2.5 LU, true peak -1.6 dBFS. Stills reviewed (preview runs): 0, 2, 4, 7, 9, 12, 15, 17.8, 19.2, 21, 23.5, 26, 28, 30, 32.5, 34, 0.3, 6.0, 22.5, 28.5 s, plus the 12-frame contact sheet. Open points: the word times inside z4 are estimated from the energy envelope, not from a forced aligner (ramp ends within about +-0.15 s of the words); the plot and milestone text are small on a phone (22-30 px).
