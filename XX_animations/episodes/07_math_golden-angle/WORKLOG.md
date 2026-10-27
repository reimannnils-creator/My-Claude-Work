# WORKLOG - 07_math_golden-angle (Math Bites #5)

## 1. Idea & hook
* **First frame (t=0):** yellow title "137.5°" and a sunflower of 260 seeds that keeps growing to 900 (sweep until 3.5 s, newest seeds green). Voice starts at 1.07 s with the question.
* **Aha:** the angle matters. 120 / 180 / 90 degrees give 3 / 2 / 4 empty spokes; 137.5077 degrees fills the disc evenly because it is as far from any simple fraction as an angle can be. Counting the spiral arms gives Fibonacci numbers (21 and 34).
* **Punchline:** end card "the most irrational angle", phi = 1 + 1/(1 + 1/(1 + ...)), FOLLOW pill on "Follow for more".

## 2. Facts & numbers
Voice lines are given (`voice_lines.json`, not regenerated). All numbers on screen are computed in `scene.js`:
```
$ python3 -c "import math;phi=(1+5**.5)/2;print(phi, phi**2, 360/phi**2, math.degrees(2*math.pi/phi**2))"
1.618033988749895 2.618033988749895 137.50776405003785 137.50776405003788
```
Screen shows `1.6180339…` (truncated), `φ² = 2.6180339…`, `137.5077…°`, `137.5077°` (truncation helper `trunc()`, so no digit is rounded up).

**Which N shows 21 and 34 arms?** (Vogel model, golden angle, 4 nearest neighbours of each seed, index difference |n-m|):
```
N=900 seeds n 600..900 : [(55, 545), (89, 511), (34, 110), (144, 34)]   -> rim shows 55/89 arms, NOT 21/34
n in 100..180          : (21, 40/40), (34, 40/40) per 40 seeds          -> pure (21,34) regime
n in 240..340          : (34), (55)                                      -> already 34/55
```
So the g5 picture uses the **first 200 seeds** (`N5 = 200`, label on screen "first 200 seeds"). Verification (`python3 verify_arms.py 200`, output in `work/logs/verify_arms.log`):
```
m=21: seeds n>=60: 141/141 have index difference 21 among their 4 nearest neighbours; 21 connected arms (n,n+21 linked), 21 residues, each residue forms one arm: True
m=34: seeds n>=80: 121/121 have index difference 34 among their 4 nearest neighbours; 34 connected arms (n,n+34 linked), 34 residues, each residue forms one arm: True
```
(arm = chain n, n+m, n+2m ... with consecutive seeds closer than 2x their nearest-neighbour distance). Seeds with n < 60 (mod 21) resp. n < 80 (mod 34) are not on a clean arm yet; they are drawn dim grey, the arms start at those indices (`ARM0` in `scene.js`). In the stills the rim numbers count 1..21 and 1..34 and match the label.
Other facts: the 120/180/90 degree flowers put all seeds on 3/2/4 rays (n*alpha mod 360 has only 3/2/4 values); 137.0 and 138.0 degrees (700 seeds) show clear spiral arms and gaps in the stills (visual check, no numeric claim).

## 3. Script & timing
`build_audio.py` SEQUENCE: open 1.0 s pause, g1..g5 with 0.6 s gap, g6 with 1.3 s gap. Total 43.334 s.

| line | start | speech | duration | detected pauses (>= 0.09 s, absolute s) |
|---|---|---|---|---|
| g1 | 1.00 | 1.07-5.38 | 4.69 | none |
| g2 | 6.29 | 6.36-13.14 | 7.20 | 8.23-8.37, 9.13-9.56, 11.38-11.55 |
| g3 | 14.09 | 14.12-20.00 | 6.22 | 15.30-15.46, 16.22-16.38, 17.17-17.26, 17.58-17.96, 18.92-19.01 |
| g4 | 20.91 | 21.00-30.43 | 9.89 | 21.96-22.29, 24.87-25.35, 28.36-28.91 |
| g5 | 31.40 | 31.48-36.98 | 5.99 | 32.43-32.53, 34.51-34.94, 35.86-36.15 |
| g6 | 37.99 | 38.03-41.67 | 4.04 | 40.49-40.93 |

There is no speech recogniser on the machine, so word times are **estimated**: `words()` in `build_audio.py` splits each line at the detected pauses (phrases written by hand next to the code) and spreads the words over each phrase by syllable count (accuracy about +-0.1 s; checked against energy peaks of g1: 20 peaks for 22 syllables). Events (all in `timeline.json`, picture and sound read the same numbers):

| event | time (s) | hangs on |
|---|---|---|
| sweep0 / sweep1 | 0 / 3.5 | hook sweep |
| golden_label | 3.23 | "one (hundred ...)" in g1 |
| c_start, c_step0, c_dt | 6.29, 6.54, 0.27 | construction, 9 seeds, one per 0.27 s |
| s120_sweep, a120_label | 9.56 | end of the pause after "little." = start of "Turn" |
| spokes3 | 12.15 | "three" |
| a180 / spokes2 | 14.09 / 15.46 | "One hundred eighty" / "two spokes" |
| a90 / spokes4 | 16.38 / 17.26 | "Ninety" / "four" |
| fractions, gaps | 17.96, 19.75 | "Simple", "gaps" |
| g4_title, phi_def | 20.91, 21.26 | "But the golden angle" |
| f_div, f_phi2 | 22.29, 24.32 | "three hundred sixty ...", "phi" |
| f_result | 24.97 | just after "squared" |
| cmp_in, cmp_bad, perfect | 25.35, 26.48, 28.91 | "is as far", "simple", "So the seeds pack perfectly" |
| s5_start, fib_strip | 31.40, 32.53 | start of g5, "and you always ..." |
| m21, m34 | 34.94, 36.15 | "Twenty-one", "thirty-four" |
| g6_start, irr, follow | 37.99, 38.98, 40.83 | end card, "irrational", "Follow" |

Sound (tonal only, `SFX_LEVEL = 0.3`, `DUCK_SFX = 0.9`): soft rising pops during the first sweep, ding after "degrees" (g1_end + 0.15), one tick per construction seed, pops at the sweeps, a low tonal thud right after "spokes" (speech end + 0.1), ticks at the formulas, sparkle after "perfectly", dings at 21 and 34, ding on the end card, pop on FOLLOW. Music `music_math(total+0.6, bpm=58, seed=17)` at RMS 0.02, `duck=0.5`. No noise effects.

## 4. Visual design
Stage: disc centre (540, 690), radius 340 (y 350-1030); header text at y 286-300 (>= 250), bottom label at y 1075-1082 (<= 1100); captions y = 1190, size 64; brand tags y 96 / 146 ("MATH BITES #5").
Colours only Y `#FFD60A`, G `#7CFF6B`, R `#FF3B30`, B `#3EA6FF` (+ white, grey for non-arm seeds). Meaning: yellow = the golden-angle flower, red = bad angles (gaps), green = emphasis/newest seed, blue = the angle `alpha` in the rule.
* `flower(cx,cy,R,N,alpha,nShown,opts)`: seed n at `c*sqrt(n)` (c = R/sqrt(N)), angle `n*alpha`, dot radius 4.5 -> 7 px; `nShown` (float) sweeps seeds in order n = 1..N (quadratic ease-out).
* g2 first half: larger scale (c = 64) with ray, turn arc and seed number for n = 1..9; second half 120 deg.
* g3 ends with a row of three mini flowers (R 150, 500 seeds) labelled 120 / 180 / 90 deg = 1/3, 1/2, 1/4 turn.
* g4: scene A the maths on top of a faint 13 % golden flower; scene B 137.0 / 137.5077 / 138.0 deg with 700 seeds each (R 158); the two bad ones dim when "perfectly" is spoken.
* g5: 200 seeds R 268 centre (540, 732). Arms are drawn as polylines through seeds n, n+m, n+2m ... (spiral arms) in 4 colours assigned by angular order of the arms at the rim (`armRank`, `armPalette`: neighbouring arms never share a colour, seam fixed). Rim numbers 1..m appear one by one so the count is visible.
* g6: 900-seed flower rotating slowly (0.05 rad/s), continued fraction of phi, FOLLOW pill at y 1075.
* Scene changes cross-fade with overlapping windows (end = next start + 0.5 s) so there is never a black gap.

## 5. Build steps (exact commands, in `/home/user/My-Claude-Work/XX_animations`)
```
python3 episodes/07_math_golden-angle/build_audio.py                 # first run: found the masking problem and the int bug
python3 -c "<scratch script>"  scipy-free neighbour statistics (see section 2) -> N=200
./make.sh 07_math_golden-angle --stills 0,0.5,2,3.4,5,7,8.8,9.5,10.5,12.5,14.5,15.6,16.8,17.5,18.5,19.8 --out <scratch>/a1
./make.sh 07_math_golden-angle --stills 0,21.5,23,24.5,25,26,27.5,29.5,30.5,32,33,35.2,35.9,36.9,38.5,41.5 --out <scratch>/a2
./make.sh 07_math_golden-angle --stills 0,23.7,24.5,32.5,35.5,36.9,40,41.8 --out <scratch>/a3
./make.sh 07_math_golden-angle --stills 5.9,9.3,13.5,20.4,30.8,37.6 --out <scratch>/t
node pipeline/render.js episodes/07_math_golden-angle --stills 35.4,37.0 --out <scratch>/u
python3 episodes/07_math_golden-angle/verify_arms.py 200 > episodes/07_math_golden-angle/work/logs/verify_arms.log
./make.sh 07_math_golden-angle                                         # final full build
```

## 6. Problems & fixes
1. `TypeError: 'float' object cannot be interpreted as an integer` in `build_audio.py` -> the event dict rounded every value, including the integer `c_nsteps` -> integers are kept as ints.
2. Masking report: `g2 -6.0 dB at 13.06 s <-- masks the voice` -> the "ugly spokes" thud was placed 0.9 s after "three", i.e. inside "spokes" -> thud now at speech end + 0.1 s; report: -12.7 dB.
3. Word timing without an ASR -> syllable-proportional estimate between detected pauses (section 3); first draft had hand-typed word indices (`14 - 3`), replaced by `w_at(cue, "word")`.
4. g5 first still: colouring seeds by `n mod 21` with 4 colours looked like random confetti, no spirals visible -> draw one polyline per residue (chain n, n+m, ...) and colour by arm; seeds below `ARM0` dim grey; number labels 1..m on the rim.
5. With 900 seeds the neighbour statistics show 55/89 arms at the rim, so "21 and 34" would not be true -> g5 uses the first 200 seeds, `verify_arms.py` proves 21 and 34 arms, on-screen note "first 200 seeds".
6. "φ²" rendered as "φ2" (separate run "2") -> use the Unicode superscript in one text run.
7. First still at t = 0 showed a tiny 60-seed dot cloud (weak hook) -> sweep starts with 260 seeds.
8. Black gap around scene changes (still at 37.92 s was empty): scenes faded out before the next one faded in -> overlapping windows.
9. g5: "34 spirals" header (descender of "p") touched the sub line and the rim numbers touched "colour = n mod 34" -> header moved up (y 286, size 96), disc smaller (R 268), label y 1082 size 44.
10. g2 construction: dashed ray alpha code ran on an empty `save/restore` (rays all full opacity) -> alpha set around the `line()` call.

## 7. Final checks
**Masking report (`work/logs/build_audio.log`)**, loudest sfx vs voice inside each line after ducking (limit <= -9 dB, aim <= -10): g1 -28.4, g2 -12.7, g3 -10.9, g4 -10.7, g5 -19.9, g6 -23.9 dB. **Worst: -10.7 dB (g4 at 22.30 s) / -10.9 dB (g3).**
**Loudness / duration (`work/checks/final_video.txt`):** 43.37 s (video), 1080x1920, 30 fps, integrated **-14.3 LUFS**, LRA 2.2 LU, true peak **-1.6 dBFS** (limit -1.5: passes by 0.1 dB, same mastering chain as the other episodes).
**Stills reviewed** (looked at the images): t = 0, 0.5, 1.81, 2, 3.4, 5, 5.42, 5.9, 7, 8.8, 9.03, 9.3, 9.5, 10.5, 12.5, 12.64, 13.5, 14.5, 15.6, 16.25, 16.8, 17.5, 18.5, 19.8, 19.86, 20.4, 21.5, 23, 23.47, 24.5, 25, 26, 27.08, 27.5, 29.5, 30.5, 30.69, 30.8, 32, 33, 34.31, 35.2, 35.4, 35.5, 35.9, 36.9, 37.0, 37.6, 37.92, 38.5, 40, 41.5, 41.53, 41.8 (final contact sheet `work/stills/contact_sheet.png` included).
**Sync check:** events come from `timeline.json`; e.g. `m21` = 34.943 = g5 start 31.403 + 3.54 s = end of the detected pause after "numbers.", i.e. the first sound of "Twenty-one"; `m34` = 36.153 = end of the pause after "Twenty-one one way,"; `s120_sweep` = 9.56 = end of the pause after "little." = start of "Turn". `render.log`: 1301 frames = 43.37 s * 30 fps.
**Open points:** word times are estimates (+-0.1 s); at the end of g3 the micro pause inside "Simple fractions | always leave gaps" is a guess at where the voice breathes; "perfect packing" is meant visually (even to the eye), not as a packing-density claim; on-screen hint "arms drawn from the outer ring" is small (28 px).
