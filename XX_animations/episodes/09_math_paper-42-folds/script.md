# Episode 09 - Math Bites #7: "42 folds"

**Length:** 33.1 s | 1080x1920, 30 fps | voice: ElevenLabs `eleven_multilingual_v2`, `river`, speed 0.97 | no stickman, calm.
**Aha:** doubling 42 times turns 0.1 mm into 439,805 km, more than the distance to the Moon. **Punchline:** 42, the answer to life, the universe and everything (Douglas Adams). **Reality check:** about 12 folds is the human limit.

## Narration (exact text of `voice_lines.json`)
| id | start (s) | text |
|---|---|---|
| p1 | 0.90 | Take a sheet of paper, one tenth of a millimeter thick. Fold it in half. Again. And again. |
| p2 | 6.93 | Every fold doubles the thickness. Seven folds: a thick notebook. Ten: as wide as your hand. Twenty-three: taller than the tallest building in the world. |
| p3 | 17.52 | Thirty folds: you are in space. And forty-two folds? Farther than the Moon. |
| p4 | 22.90 | Forty-two. The answer to life, the universe, and everything. |
| p5 | 27.17 | In real life, nobody can fold paper more than about twelve times. Follow for more. |

## Storyboard
| time | picture |
|---|---|
| 0.0 | hook, first frame: title **42 FOLDS** / "of a 0.1 mm sheet of paper", a flat white sheet (side view, drawn 18 px thick for visibility) |
| 3.9 / 4.8 / 5.5 | fold 1, 2, 3 (right half rotates over the left half, stack gets half as long and twice as thick, crease in yellow); label "thickness 0.1 -> 0.2 -> 0.4 -> 0.8 mm" ("drawing not to scale") |
| 6.9 | log axis fades in (0.1 mm ... 100 000 km), green bar; counter "fold n" + thickness readout with automatic unit; "x 2 every fold" while the counter goes 3 -> 6 |
| 8.9 - 10.3 | fold 7 = 12.8 mm, marker "notebook 12.8 mm" on "notebook" |
| 11.2 - 12.8 | fold 10 = 10.2 cm, marker "hand 10.2 cm" on "hand" |
| 13.6 - 15.7 | counter races 10 -> 23, ends on "Twenty-three" = 838.9 m, marker "Burj Khalifa 828 m" on "building" |
| 17.5 - 19.2 | 23 -> 30 = 107.4 km, red ring on the bar, marker "edge of space 100 km" on "space" |
| 19.7 - 21.8 | Moon marker "Moon 384,400 km" appears at "And", counter 30 -> 42, 439.8 thousand km (= 439,805 km), yellow ring + "+55,405 km farther" on "Moon" |
| 22.9 | giant **42**, "the answer to life, / the universe, and everything", source line "Douglas Adams, The Hitchhiker's Guide to the Galaxy" |
| 27.2 | axis again: bar falls from 42 to 12 folds = 41.0 cm, Moon line faded, "in real life", marker "record: 12 folds - Britney Gallivan, 2002", FOLLOW pill on "Follow" |

## Upload
**Title:** `Fold paper 42 times: farther than the Moon? #shorts`

**Description:**
> A sheet of paper is 0.1 mm thick and every fold doubles it: 7 folds = a thick notebook, 10 = a hand, 23 = taller than the Burj Khalifa, 30 = outer space, 42 = 439,805 km, farther than the Moon. In real life the record is only 12 folds. And yes, 42 is the answer to life, the universe and everything (Douglas Adams, The Hitchhiker's Guide to the Galaxy).
> #math #exponential #paperfolding #moon #42 #shorts

**Tags:** paper folding, 42 folds, exponential growth, doubling, moon, hitchhiker's guide to the galaxy, douglas adams, math shorts

## Fact notes (numbers verified with `verify_numbers.py`, output in `work/logs/verify_numbers.log`)
| folds n | 0.1 mm * 2^n | compared with |
|---|---|---|
| 7 | 12.8 mm | thick notebook |
| 10 | 102.4 mm (shown "10.2 cm") | a hand's width |
| 12 | 409.6 mm (shown "41.0 cm") | the real-world record |
| 23 | 838.9 m | Burj Khalifa 828 m (first n above it is 23) |
| 30 | 107.4 km | Karman line 100 km (first n above it is 30) |
| 42 | 439,805 km | Moon 384,400 km mean distance (41 folds give 219,902 km, so 42 is the first n beyond the Moon; +55,405 km, x1.144) |

* The log axis makes the Moon and the 42-fold bar only about 2.6 px apart (ratio 1.144 = 0.058 decades), hence the extra "+55,405 km farther" annotation.
* The drawing in p1 is exaggerated (the sheet is 18 px thick on screen, the real one 0.1 mm), labelled "drawing not to scale".
* Britney Gallivan folded a sheet of paper 12 times in 2002 (the commonly cited record for single-direction folding; she used a very long roll, about 1.2 km, of toilet paper - general knowledge, not shown on screen). The narration says "about twelve times".
* 42 as "the answer to life, the universe, and everything": Douglas Adams, *The Hitchhiker's Guide to the Galaxy* (1979 novel). Shown as small text in p4. That the 42nd doubling passes the Moon is a coincidence, not part of the book.
* The idealised 0.1 mm * 2^n ignores that a real fold needs length: a physical sheet cannot be folded 42 times.
