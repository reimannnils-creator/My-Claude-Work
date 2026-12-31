# Episode 06 - Math Bites #4: "Pi from randomness"

Length 35.1 s, 1080x1920, 30 fps. Voice: ElevenLabs `river`, speed 0.97 (files in `audio/voice`, texts in `voice_lines.json`). No stickman.

## Narration and storyboard
| id | time | line | picture |
|---|---|---|---|
| z1 | 0.9 | Here is a way to find pi with no circles to measure. Just luck. | title card "pi = ? with random darts" (visible in frame 1); "just luck" pops after the pause |
| z2 | 5.3 | Take a square with a quarter circle inside. Now throw darts at it, completely at random. | square appears, blue quarter-circle arc is drawn, then the first ten darts drop in one by one (0.7 s apart) |
| z3 | 10.6 | Count the darts that land inside the circle. Divide by all the darts, and multiply by four. | readout: "inside k", then "/ N", then "4 x", then "= estimate" (N = 10, k = 9, 3.6000) |
| z4 | 16.5 | Ten darts: a rough guess. A thousand darts: getting closer. Twenty thousand: very close to three point one four. | N runs 10 -> 1000 on "A thousand" and 1000 -> 20000 on "Twenty thousand"; convergence plot; milestone list 3.6000 / 3.1680 / 3.1390 |
| z5 | 24.2 | Why does it work? The quarter circle covers exactly pi over four of the square. So the darts have to find pi. | quarter circle shaded, "pi/4", k/N = 0.78475 next to pi/4 = 0.78540, "4 x k / N ~ pi" |
| z6 | 31.4 | Pi, from pure luck. Follow for more. | big pi, our 3.1390 next to true 3.1416, FOLLOW pill |

## Upload
**Title:** `Find pi by throwing random darts #shorts`

**Description:** Throw random darts at a square with a quarter circle inside. Count how many land in the circle, divide by all darts, multiply by four: the estimate creeps towards pi (a Monte Carlo method). This demo uses a fixed random seed; 20000 darts gave 3.1390.
#math #pi #montecarlo #probability #shorts

**Tags:** pi, monte carlo, random, darts, probability, estimate pi, math shorts

## Fact notes
* Unit square, quarter circle radius 1 centred at the corner: area pi/4 = 0.785398. A uniform random point lands inside with probability pi/4, so 4 x (inside/all) -> pi (law of large numbers).
* Typical error at N = 20000 is about 4*sqrt(p(1-p)/N) = 0.0116, so the third digit is luck; this video shows one real run (seed 9), not a promise. See WORKLOG section 2.
