# WORKLOG - 09_math_exponential-paper-folds

## 1. Idea & hook
Feedback on the first version: the video must not only be about paper, the topic is exponential growth with the paper as the example, and the ending is a lesson, not a joke (the joke ending was removed). So: first frame = title "ONE SHEET OF PAPER", the sheet lying flat, "fold 0" and "0.1 mm" in green. Aha: doubling looks slow at first (on a linear chart 20 of the 30 bars are under one pixel) and then explodes; the last fold alone adds as much as everything before it. Punchline: only 42 folds pass the Moon (439,805 km vs 384,400 km); 2^42 = 4.4 trillion beats the linear intuition 42 x 0.1 mm = 4.2 mm. Then FOLLOW.

## 2. Facts & numbers
All numbers on screen are computed in `scene.js` from `thick(n) = 0.1 mm * 2^n`; `verify_numbers.py` recomputes them independently and checks every comparison (log: `work/logs/verify_numbers.log`, exit code 0).
```
python3 verify_numbers.py
  n= 0  0.1 mm | n= 1  0.2 mm | n= 2  0.4 mm | n= 3  0.8 mm
  n= 7  12.8 mm            n=10  102.4 mm
  n=23  838,860.8 mm = 838.9 m   (n=22: 419.4 m)       Burj Khalifa 828 m   -> taller: OK
  n=29  53.7 km   n=30  107,374,182.4 mm = 107.4 km    edge of space 100 km -> above: OK (n=29 is not)
  n=40  109,951 km   n=41  219,902 km (< 384,400 km: OK)   n=42  439,805 km (> Moon: OK, +55,405 km, x1.144)
  42 is the first n beyond the Moon: OK;  first n above Burj / space = 23 / 30: OK
  log-axis crossings: Burj 22.98, space 29.90, Moon 41.81
  fold 30 adds 53.7 km = stack after 29 folds 53.7 km: OK
  folds 1..20 under 1 px on the 520 px linear chart (fold 20: 0.51 px, fold 21: 1.02 px): OK
  2^42 = 4,398,046,511,104 (4.398 trillion); 0.1 mm * 2^42 = 439,804.65 km -> shown 439,805 km: OK
  42 x 0.1 mm = 4.2 mm (intuition); reality/intuition = 104,715,393,122
```
Reference values: Burj Khalifa 828 m, edge of space (Karman line) 100 km, mean Moon distance 384,400 km (standard figures, typed once in `verify_numbers.py` and `scene.js`).

## 3. Script & timing
Lines p1..p5 (7.05 / 12.72 / 4.68 / 4.18 / 4.62 s). Sequence: open 0.9 s, p1..p4 with 0.6 s gaps except p3 (1.1 s: the "last fold = everything before" panel needs reading time), last gap 1.3 s; total 38.17 s. Line starts: p1 0.90, p2 8.51, p3 21.79, p4 27.53, p5 32.27 s.
Detected pauses (from `work/logs`/`timeline.json`, relative to the line start):
* p1: 0.97-1.13, 2.24-2.53, 3.22-3.40, 4.07-4.46, 4.86-5.05, 5.68-5.90, 6.25-6.46 (= after "paper,", "thick.", "half:", "thick.", "Again:", "times.", "Again:")
* p2: 1.49-1.99, 2.92-3.39, 4.96-5.09, 5.67-5.77, 5.81-6.30, 6.99-7.30, 8.31-8.83, 9.85-10.30
* p3: 1.55-1.93; p4: 2.66-3.04; p5: 1.49-1.59, 2.60-3.18 (the last one is the pause before "Follow").
**Word timing inside a phrase is estimated** (syllable counts between the exact pauses); phrase boundaries are exact. Events (s, absolute): p1 folds start 3.43 / 5.36 / 6.80 (= pause ends before "Fold it in half", "Again", "Again"), durations 0.65 / 0.55 / 0.45, x2 pops 4.08 / 5.91 / 7.25 (just before "twice / four times / eight"); p2 title 8.56, bars 10.5 (= end of the pause before "Every step doubles"), 0.09 s apart, "x2 every fold" 10.5-12.2, bar 7 yellow 12.30 ("seven"), "notebook" label 13.60, bar 10 yellow 15.21 ("ten"), "hand" label 16.31, cross-fade to the tower 16.87, counter 10 -> 23 from 17.09 to 18.36 (the tip passes 828 m at 18.36 = end of "twenty-three"); p3: counter 23 -> 30 from 21.99 to 22.84, the tip passes 100 km at 22.83, linear chart in at 23.60, bars 1-24 from 23.82 (0.045 s apart), "THEN IT EXPLODES" + bars 25-30 from 25.00 (0.16 s apart), bar 30 split 26.11 (= speech end + 0.05), "exactly the same!" 26.46; p4: title 27.63, bars 40 / 41 at 27.88 / 28.38, "not there yet" 28.63, Moon line 28.73, bar 42 climbs 29.28-30.13 and crosses the line at 30.03 (87.4 % of its height, linear), "ONLY 42" 30.57 (= pause end); p5: row of x2 from 32.72, "42 times = ..." 33.77/34.02, "your intuition" 34.20, "reality" 35.15 (= pause start), FOLLOW 35.71 (= pause end).
Sound: hook ding 0.1 s; ticks on creases and bar growth, pops on every x2 / label, dings after words (Burj 18.48 in the pause, space 23.36 in the pause, p3 end 26.18, Moon sparkle 30.22 in the pause). SFX_LEVEL 0.3, DUCK_SFX 0.9, music_math(total+0.6, 58 bpm, seed 9) at RMS 0.02, duck 0.5.

## 4. Visual design
Black, yellow `#FFD60A`, light green `#7CFF6B`, red `#FF3B30`, blue `#3EA6FF` (white only for text/paper). Brand tags y=96 / 146, captions y=1190 size 64, content between y=250 and y=1100. Six scenes, each cross-faded 0.3 s into the next:
1. p1 (title y=290, subtitle 362, "fold n" y=520, side view with ground y=800, layer height 22 px, 760 px sheet, ">>x2<<" pop at x=830/y=690, "thickness" y=882, value y=962, doubling trail y=1052). The fold is physical: the right half rotates over the left half, the block is re-centred, layers 1->2->4->8.
2. p2a linear bars folds 1..10 (baseline y=1000, bar 10 = 400 px, numbers y=1042 size 40): "starts almost flat then shoots up".
3. p2b/p3a log-scale tower (1 decade = 64 px, base y=1080, axis x=200, bar x=212-262, labels size 40 at x=346): needed because notebook, hand, Burj Khalifa and space span 9 orders of magnitude; the note "log scale: each tick = x10" is on screen.
4. p3b linear bars folds 1..30 (baseline y=1000, fold 30 = 520 px): exponential look; "SLOW AT FIRST" (white) -> "THEN IT EXPLODES" (red); bracket "folds 1 to 20: under 1 pixel" (number computed in code); bar 30 split in two equal halves with legend squares (yellow = this fold adds, green = stack before).
5. p4 linear bars folds 40/41/42 (baseline y=990, fold 42 = 520 px, Moon line at y=535 = 87.4 %): the Moon crossing is clearly visible here (on the log axis it would be ~2 px). The part of bar 42 above the line is yellow.
6. p5 conclusion card: title y=275, x2 row y=366, "42 times = 4,398,046,511,104" y=446, intuition (blue/white) y=575, reality (green) y=725-923, FOLLOW pill y=1052.
Linear vs log is deliberate: the log tower shows many references on one axis, the linear charts show the explosion.

## 5. Build steps
```
cd /home/user/My-Claude-Work/XX_animations
python3 episodes/09_math_exponential-paper-folds/verify_numbers.py | tee episodes/09_math_exponential-paper-folds/work/logs/verify_numbers.log
./make.sh 09_math_exponential-paper-folds --stills 0.3,3.8,4.6,6.2,7.7,9.0,11.0,12.8,14.2,16.5,17.9,18.7,20.5,22.2,23.3,24.5,25.6,26.6,27.9,29.0,29.7,30.6,32.4,33.7,34.9,36.5 --out <scratch>/a
python3 pipeline/contact_sheet.py <scratch>/a <scratch>/a_sheet.png 7 330
(fixes, then more --stills runs at 17.0/17.1/17.2/23.7/27.05/28.5/29.2/30.5 ...)
./make.sh 09_math_exponential-paper-folds      # final full build, run last (no stray audio/mix.wav)
```

## 6. Problems & fixes
* First masking run: p3 -8.9 dB at 25.95 s (thud under "explodes") -> split moved to speech end + 0.05 s, other effects lowered (p2 -11.4 -> -13.9, p4 -10.8 -> -13.1, p5 -10.7 -> -14.2).
* p4: title "ONLY 42" with its ring collided with the "439,805 km" label and the brand tag -> chart lowered/shrunk (fold 42 = 520 px), ring on the title replaced by a scale pulse.
* p4: "+55,405 km past the Moon" sat right above "not there yet" -> "not there yet" fades out when bar 42 crosses the line; Moon icon moved right so it no longer touches the bar.
* p1: "drawing not to scale" touched "thickness", the trail ran to x=24 (too wide) -> thickness block 12 px lower, trail font 42 and short arrows.
* The 0.5 s scene cross-fade made titles overlap with the tower readout (17.0-17.2 s) -> cross-fade 0.3 s, "SLOW AT FIRST" starts 0.3 s after the chart.
* p3 panel "exactly the same!" was visible less than 1 s before the next scene faded in -> p3 gap 0.6 -> 1.1 s (video 37.67 -> 38.17 s).
* The comparison labels "838.9 m > 828 m" had a heavy glow with the black outline -> glow removed.
* `--stills` runs rebuild audio and leave `audio/mix.wav`; the final full `./make.sh` was run last (it converts to `audio/mix.flac` and removes the wav).

## 7. Final checks
Masking (loudest effect vs voice inside each line, after ducking, all <= -9 dB, aim <= -10): p1 -17.6, p2 -13.9, p3 -16.5, p4 -13.1, p5 -14.2 dB (worst -13.1). Duration 38.17 s, 1080x1920, 30 fps. Loudness -14.8 LUFS (target about -14), true peak -1.7 dBFS, LRA 2.0 LU.
Stills reviewed at full size: 6.2, 13.8, 18.7, 23.3, 26.8 (previous timing), 28.5, 29.7, 30.5, 36.5 s; as contact sheets (two or more full rounds): 0.3 ... 36.5 s listed in section 5 and the 12 evenly spaced frames in `work/stills/contact_sheet.png`.
Open points: word positions inside phrases are estimated (phrase boundaries exact); the last small changes after the final contact sheet (the "SLOW AT FIRST" start 0.3 s later) were not re-inspected frame by frame; the p3 -> p4 transition and the bar-to-tower cross-fades last 0.3 s with overlapping layers; the log tower makes the 30-fold crossing only ~2 px (the text "107.4 km > 100 km" and the ring carry it).
