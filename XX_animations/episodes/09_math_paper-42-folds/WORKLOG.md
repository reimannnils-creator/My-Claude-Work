# WORKLOG - 09_math_paper-42-folds (Math Bites #7)

## 1. Idea & hook
* **First frame (t=0):** yellow title "42 FOLDS - of a 0.1 mm sheet of paper" and a white sheet seen from the side. The voice starts at 0.98 s.
* **Aha:** doubling is violent: 0.1 mm * 2^42 = 439,805 km, farther than the Moon. Shown as a counter, a live thickness readout and a log axis where every fold adds the same height.
* **Punchline:** "42 - the answer to life, the universe and everything" (Douglas Adams, The Hitchhiker's Guide to the Galaxy, small source line). Then the reality check (record 12 folds, Britney Gallivan 2002) and the FOLLOW pill.

## 2. Facts & numbers
`python3 verify_numbers.py` (also saved as `work/logs/verify_numbers.log`):
```
n= 3  thickness =                  0.8 mm
n= 7  thickness =                 12.8 mm
n=10  thickness =                102.4 mm
n=12  thickness =                409.6 mm
n=23  thickness =            838,860.8 mm =          838.861 m
n=30  thickness =        107,374,182.4 mm =      107,374.182 m =        107.374 km
n=42  thickness =    439,804,651,110.4 mm =  439,804,651.110 m =    439,804.651 km
n=23: 838.9 m vs Burj Khalifa 828 m -> taller
n=30: 107.4 km vs Karman line 100 km -> above
n=42: 439,805 km vs Moon 384,400 km -> farther (+55,405 km, x1.144)
first n beyond the Moon: 42  (n=41 gives 219,902 km)
first n above the Burj Khalifa: 23  first n above the Karman line: 30
record n=12: 40.96 cm
```
Reference values: Burj Khalifa 828 m, Karman line 100 km, mean Earth-Moon distance 384,400 km (standard figures, hard-coded in `scene.js` and `verify_numbers.py`). Britney Gallivan, 12 folds, 2002 (from the brief; the narration says "about twelve times").
**Automatic units** (`fmt()` in `scene.js`): < 100 mm -> mm (12.8 mm), < 1000 mm -> cm (102.4 mm is shown as "10.2 cm", 409.6 mm as "41.0 cm"), < 1000 m -> m (838.9 m), < 1000 km -> km (107.4 km), < 100,000 km -> km with thousands separator, >= 100,000 km -> "thousand km" (439.8 thousand km) plus a small exact line "= 439,805 km". Note: n=10 is therefore displayed "10.2 cm", not "102.4 mm".
**Log axis geometry:** `y = 1065 - (log10(metres) + 4) * 44.14`, so 0.1 mm is at y 1065, 100,000 km at y 536, top of the axis (10^8.8 m) at y 500; every fold moves the bar tip up by log10(2) * 44.14 = 13.3 px. Markers: notebook y 972, hand 932, Burj 760, edge of space 668, Moon 509.5; the 42-fold tip is at y 506.9, i.e. only 2.6 px above the Moon line (ratio 1.144 = 0.058 decades) - addressed in section 6.

## 3. Script & timing
`build_audio.py` SEQUENCE: open 0.9 s pause, p1..p4 with 0.6 s gap, p5 with 1.3 s gap. Total 33.114 s.

| line | start | speech | detected pauses (>= 0.09 s, absolute s) |
|---|---|---|---|
| p1 | 0.90 | 0.98-5.96 | 1.91-2.06, 3.47-3.89, 4.65-4.84, 5.28-5.49 |
| p2 | 6.93 | 6.95-16.61 | 8.62-8.94, 10.45-10.54 (inside "note|book", ignored with `skip=(1,)`), 10.77-11.18, 11.49-11.75, 13.00-13.61, 14.25-14.58 |
| p3 | 17.52 | 17.62-22.01 | 18.40-18.58, 19.40-19.75, 20.79-21.11 |
| p4 | 22.90 | 22.95-26.23 | 23.60-23.85, 24.66-24.80 |
| p5 | 27.17 | 27.24-31.45 | 30.29-30.73 |

No speech recogniser is available, so word times are estimated (syllable-proportional between the detected pauses, `words()`; accuracy about +-0.1 s). Events:

| event | time (s) | hangs on |
|---|---|---|
| tenth | 2.22 | "tenth" -> thickness label 0.1 mm |
| fold1 / fold2 / fold3 | 3.89 / 4.84 / 5.49 (0.62 s each) | "Fold" / "Again" / "And again" |
| ax_in, dbl | 6.93, 7.58 | start of p2, "doubles" ("x 2 every fold") |
| n7, n7_end, notebook | 8.94, 9.73, 10.25 | "Seven", end of "folds", "notebook" |
| n10, n10_end, hand | 11.18, 11.49, 12.75 | "Ten", end of "Ten", "hand" |
| n23, n23_end, burj | 13.61, 14.25, 15.69 | "Twenty-three", its end, "building" |
| p3_start, n30_end, space | 17.52, 18.40, 19.19 | "Thirty folds", end of "folds", "space" |
| moon_show, n42_start, n42_end, moon | 19.75, 19.96, 20.79, 21.83 | "And", "forty-two", end of "folds?", "Moon" |
| p4_start, forty2, answer, universe, source | 22.90, 22.95, 24.01, 24.98, 26.33 | "Forty-two", "answer", "universe", speech end + 0.1 |
| p5_start, drop, twelve, follow | 27.17, 27.78, 29.75, 30.68 | start, "nobody", "twelve", "Follow" |

The fold counter is piecewise linear through anchors derived from these events (3 -> 6 over the first sentence, 7 on "Seven folds", 10 on "Ten", 10 -> 23 racing during the pause before "Twenty-three" and ending when the word ends, 23 -> 30, 30 -> 42 during "forty-two folds"); the display uses `floor(n)` so the readout always shows exact `0.1 mm * 2^n`.
Sound (tonal only): ding at the start, a rising pop per fold (placed at the end of each fold), ticks while the counter races, dings **after** the words "Seven folds", "Ten", "Twenty-three", pops on the markers, ding + pop for "space", sparkle after the counter reaches 42, ding after "Forty-two", ding after "everything", pop on FOLLOW. Music `music_math(total+0.6, bpm=58, seed=23)` at RMS 0.02, `duck=0.5`, `SFX_LEVEL=0.3`, `DUCK_SFX=0.9`. No noise effects.

## 4. Visual design
Brand tags y 96 / 146 ("MATH BITES #7"), captions y 1190 size 64, everything else in y 270-1100.
* **p1 scene:** title y 300 (size 128), subtitle y 392; sheet drawn as 720 px long, 18 px thick layers (white with black 2 px gaps), ground line y 843; fold = right half rotates -180 deg about the crease at the top of the stack (so the layers stack correctly), then the stack slides to the centre. Thickness label (green, size 78) below the ground line, "drawing not to scale".
* **axis scene:** top block (counter "fold n" size 110 at y 322, readout size 74 at y 424, exact km line y 474); log axis at x 200 with 13 decade labels (size 24, right-aligned at x 184); bar x 212-262 (green, glow) with a yellow tip; each marker = coloured level line (dashed across the screen, solid next to the bar), label "name + value" at x 346, small icon at x 985 (notebook, hand, tower, stars, moon). Colours: bar green, readout green/yellow, references blue, edge of space red, Moon yellow.
* **42 scene:** "42" size 460 at y 600 (pop-in), the quote in two lines (y 880/950), source line size 28 blue (y 1035).
* **p5 scene:** same axis, bar glides from 42 down to 12 folds (41.0 cm), Moon marker faded, "in real life" (red), marker "record: 12 folds / Britney Gallivan, 2002", FOLLOW pill at (640, 1075).
* Cross-fades with overlapping windows (end = next start + 0.5 s): no black gaps.

## 5. Build steps (exact commands, in `/home/user/My-Claude-Work/XX_animations`)
```
python3 episodes/09_math_paper-42-folds/verify_numbers.py | tee episodes/09_math_paper-42-folds/work/logs/verify_numbers.log
python3 episodes/09_math_paper-42-folds/build_audio.py                    # timeline, events, masking report
./make.sh 09_math_paper-42-folds --stills 0,1.5,4.2,5.3,6.0,7.5,9.6,10.6,12.8,14.4,16.5,18.4,19.4,21.0,22.0,23.5 --out <scratch>/b1
./make.sh 09_math_paper-42-folds --stills 4.2,5.0,6.2,24.5,25.6,27.5,28.6,29.6,30.4,31.5,32.5 --out <scratch>/b2
./make.sh 09_math_paper-42-folds --stills 6.5,26.0,26.7,27.1 --out <scratch>/t
node pipeline/render.js episodes/09_math_paper-42-folds --stills 22.2,26.6 --out <scratch>/u
./make.sh 09_math_paper-42-folds                                           # final full build
```

## 6. Problems & fixes
1. Spurious pause: the detector found a 0.09 s dip inside "note|book" (10.45-10.54) so p2 had 6 pauses for 6 phrases + 1 -> `words(..., skip=(1,))`.
2. First layout idea (counter block in the right column) collided with the marker labels at y 884-937 and the Moon label at y 323 -> axis top lowered to y 500 (44 px/decade), counter + readout moved to the top block y 270-490.
3. p1 first stills: the folded stack was only 70 x 112 px and the scene looked empty -> sheet 720 px long, layers 18 px.
4. Log scale: 42 folds vs the Moon differ by only 2.6 px, "farther than the Moon" is not visible -> Moon marker appears one phrase earlier ("And"), tip ring flash and the annotation "+55,405 km farther" (computed 439,805 - 384,400) on the word "Moon", exact number line "= 439,805 km" under the readout.
5. Black gap in cross-fades (scenes faded out before the next faded in) -> overlapping windows.
6. A `pkill` meant for a background build also killed the shell that was applying my edit; the edit did not apply and the build was restarted - I re-applied the edit from a script file and rebuilt (no generated file was hand-edited).
7. Readout for n=10 shows "10.2 cm" (unit thresholds) while the brief lists 102.4 mm - documented in section 2, value identical.

## 7. Final checks
**Masking report (`work/logs/build_audio.log`)**, loudest sfx vs voice inside each line after ducking (limit <= -9 dB): p1 -27.9, p2 -11.0, p3 -10.4, p4 -15.6, p5 -17.0 dB. **Worst: -10.4 dB (p3 at 18.57 s).**
**Loudness / duration (`work/checks/final_video.txt`):** 33.13 s, 1080x1920, 30 fps, integrated **-14.6 LUFS**, LRA 2.5 LU, true peak **-1.7 dBFS**. `render.log`: 994 frames.
**Stills reviewed** (looked at the images): t = 0, 1.38, 1.5, 4.14, 4.2, 5.0, 5.3, 6.0, 6.2, 6.5, 6.9, 7.5, 9.66, 9.6, 10.6, 12.42, 12.8, 14.4, 15.18, 16.5, 17.94, 18.4, 19.4, 20.7, 21.0, 22.0, 22.2, 23.46, 23.5, 24.5, 25.6, 26.0, 26.22, 26.6, 26.7, 27.1, 27.5, 28.6, 28.97, 29.6, 30.4, 31.5, 31.73, 32.5 (final `work/stills/contact_sheet.png` included).
**Sync check:** the counter anchors come from the events: e.g. the readout switches to "fold 7 / 12.8 mm" at 9.73 s (end of "Seven folds"), "fold 10" at 11.49 s, "fold 23 / 838.9 m" at 14.25 s (end of "Twenty-three"), "fold 30" at 18.40 s, "fold 42" at 20.79 s - all taken from `timeline.json`.
**Open points:** word times are estimates (+-0.1 s); the hand icon is a rough sketch; the Moon-vs-42 difference stays small on a log axis (compensated by the annotation); facts about Gallivan beyond "12 folds, 2002" (toilet-paper roll) are general knowledge, not shown on screen.
