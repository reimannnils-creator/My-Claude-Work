# Episode 09 - Math Bites #7: "Exponential growth: 42 folds to the Moon"

Length 38.17 s, 1080x1920, 30 fps. Voice: ElevenLabs `river`, speed 0.97 (lines p1..p5, untouched). No stickman. Tonal SFX only.

## Narration and storyboard
| id | time (s) | line | picture |
|---|---|---|---|
| p1 | 0.9 | Take a sheet of paper, a tenth of a millimeter thick. Fold it in half: twice as thick. Again: four times. Again: eight. | title "ONE SHEET OF PAPER", side view of the sheet (frame 1: "fold 0", "0.1 mm"); three folds really double the layers, big yellow x2 pop after each, readout 0.1 -> 0.2 -> 0.4 -> 0.8 mm and the trail "0.1 mm -> 0.2 mm -> 0.4 mm -> 0.8 mm" |
| p2 | 8.5 | This is exponential growth. Every step doubles. After seven folds you hold a thick notebook. After ten, the width of your hand. After twenty-three, taller than the tallest building in the world. | title "EXPONENTIAL GROWTH"; linear bar chart folds 1..10 (flat at first, then up), "x2 every fold"; bar 7 yellow + "notebook 12.8 mm", bar 10 "hand 102.4 mm"; cross-fade to the log-scale tower (counter 10 -> 23) with markers notebook / hand / Burj Khalifa 828 m, ring at 838.9 m > 828 m |
| p3 | 21.8 | Thirty folds reach space. Doubling looks slow at first, then it explodes. | tower to fold 30, red "edge of space 100 km", ring, 107.4 km > 100 km; then linear bars folds 1..30: "SLOW AT FIRST" (bracket "folds 1 to 20: under 1 pixel"), "THEN IT EXPLODES", bar 30 split yellow/green: "this fold adds 53.7 km = stack before 53.7 km, exactly the same!" |
| p4 | 27.5 | Forty-two folds, and the stack reaches past the Moon. Only forty-two. | "42 FOLDS", linear bars fold 40 / 41 (219,902 km, "not there yet") under the dashed Moon line (384,400 km); bar 42 climbs, crosses the line (yellow above it), ring, 439,805 km, "+55,405 km past the Moon"; title becomes "ONLY 42" |
| p5 | 32.3 | That is why exponential growth beats our intuition. Follow for more. | "EXPONENTIAL GROWTH", x2 x2 x2 x2 ... x2, "42 times = 4,398,046,511,104"; "your intuition: 42 x 0.1 mm = 4.2 mm" vs "reality: 4.4 trillion x 0.1 mm = 439,805 km, past the Moon"; FOLLOW pill |

## Upload
**Title:** `Fold paper 42 times and you reach the Moon #shorts`

**Description:** A sheet of paper is 0.1 mm thick. Every fold doubles it - and that is exponential growth. After 7 folds a notebook, after 10 your hand, after 23 taller than the Burj Khalifa, after 30 you are in space, and after only 42 folds the stack passes the Moon. Doubling looks slow at first, then it explodes - the reason exponential growth beats our intuition.
#math #exponentialgrowth #paperfolding #moon #shorts

**Tags:** exponential growth, paper folding, fold paper to the moon, doubling, powers of two, 2^42, math shorts, math bites

## Fact notes
* thickness(n) = 0.1 mm x 2^n: n=7 12.8 mm (notebook), n=10 102.4 mm (hand), n=23 838.9 m (Burj Khalifa 828 m; n=22 is 419.4 m), n=30 107.4 km (edge of space / Karman line 100 km; n=29 is 53.7 km), n=41 219,902 km, n=42 439,805 km (Moon, mean distance 384,400 km, so +55,405 km, x1.144). 42 is the first fold count beyond the Moon. All verified in `verify_numbers.py`.
* Each fold adds the height of the whole stack so far: fold 30 adds 53.7 km, the stack before it is 53.7 km. This is shown on the linear chart (bar 30 split in two equal halves).
* On the linear chart of folds 1..30 (fold 30 = 520 px) the bars of folds 1..20 are lower than one pixel (fold 20: 0.5 px, fold 21: 1.0 px).
* 2^42 = 4,398,046,511,104 (about 4.4 trillion); 0.1 mm x 2^42 = 439,804.65 km. "Intuition" = adding 0.1 mm per fold: 42 x 0.1 mm = 4.2 mm, so reality is about 1.05 x 10^11 times larger.
* The log tower is labelled "log scale: each tick = x10"; on it the tip passes the Burj Khalifa at fold 22.98 and space at 29.90 (only a few pixels), which is why the 30-fold comparison and the Moon crossing are drawn on linear charts.
* The paper in the p1 drawing is exaggerated ("drawing not to scale"); the folds are drawn as real halving: each fold halves the length and doubles the layers.
* Real life (not in the video): a sheet cannot be folded more than about 12 times in the usual way (Britney Gallivan's record, 2002, used a very long sheet); the maths above is the idealised case.
