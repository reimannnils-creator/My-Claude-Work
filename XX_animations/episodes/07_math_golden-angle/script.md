# Episode 07 - Math Bites #5: "The golden angle"

**Length:** 43.3 s | 1080x1920, 30 fps | voice: ElevenLabs `eleven_multilingual_v2`, `river`, speed 0.97 | no stickman, calm.
**Aha:** an angle that no simple fraction approximates packs seeds perfectly - and the arms you count are Fibonacci numbers.

## Narration (exact text of `voice_lines.json`)
| id | start (s) | text |
|---|---|---|
| g1 | 1.00 | Why do sunflower seeds turn by exactly one hundred thirty seven point five degrees? |
| g2 | 6.29 | Each new seed grows a little further out, and turns a little. Turn by one hundred twenty degrees, and you get three ugly spokes. |
| g3 | 14.09 | One hundred eighty degrees: two spokes. Ninety degrees: four. Simple fractions always leave gaps. |
| g4 | 20.91 | But the golden angle, three hundred sixty degrees divided by phi squared, is as far from any simple fraction as an angle can be. So the seeds pack perfectly. |
| g5 | 31.40 | Count the spirals, and you always find Fibonacci numbers. Twenty-one one way, thirty-four the other. |
| g6 | 37.99 | Nature found the most irrational angle there is. Follow for more. |

## Storyboard
| time | picture |
|---|---|
| 0.0 | hook, first frame: title **137.5 deg** over a sunflower (260 seeds already, 900 after the sweep ends at 3.5 s). Newest seeds are green. "the golden angle" appears at "one hundred ..." |
| 6.3 | construction: seeds 1..9 at 137.5 deg, ray + turn arc per seed, "radius = c*sqrt(n)", "angle = n*alpha" |
| 9.6 | alpha = 120 deg (red): 900 seeds sweep out, three spokes, "3 spokes, big gaps" |
| 14.1 | alpha = 180 deg: two spokes; at "Ninety" alpha = 90 deg: four spokes |
| 18.0 | recap row of three mini flowers 120 / 180 / 90 deg = 1/3, 1/2, 1/4 turn, "simple fractions = gaps" |
| 20.9 | maths: phi = (1+sqrt5)/2 = 1.6180339..., 360 deg / phi^2 (phi^2 = 2.6180339...), = 137.5077...deg (all computed in JS) |
| 25.4 | three flowers side by side: 137.0 deg (gaps, spiral arms), 137.5077 deg (even, green ring, "perfect packing"), 138.0 deg (gaps) |
| 31.4 | 200 seeds; Fibonacci strip 1 1 2 3 5 8 13 **21 34** 55; then arms coloured by n mod 21 with the rim numbered 1..21 ("21 spirals"), then n mod 34 numbered 1..34 ("34 spirals") |
| 38.0 | end card: 900-seed sunflower, "the most irrational angle", phi = 1 + 1/(1 + 1/(1 + ...)), FOLLOW pill at "Follow" |

## Upload
**Title:** `Why sunflower seeds turn 137.5 degrees (the golden angle) #shorts`

**Description:**
> Sunflower seeds sit at radius c*sqrt(n) and turn by 137.5 degrees each. Try 120, 180 or 90 degrees and you get ugly spokes. The golden angle, 360/phi^2 = 137.5077..., is the angle farthest from any simple fraction, so the seeds pack perfectly and the spirals you count are Fibonacci numbers: 21 one way, 34 the other.
> #math #goldenangle #fibonacci #sunflower #shorts

**Tags:** golden angle, 137.5 degrees, sunflower, fibonacci, golden ratio, phi, phyllotaxis, vogel spiral, math shorts

## Fact notes
* Vogel's model (1979): seed n at r = c*sqrt(n), theta = n*alpha. Used exactly like that in `flower()`.
* Golden angle = 360 deg / phi^2 = 360 deg * (1 - 1/phi) = 137.50776405...deg (JS and Python agree).
* 120 / 180 / 90 deg put every seed on 3 / 2 / 4 radial lines (n*alpha only takes 3 / 2 / 4 values mod 360) - visible gaps.
* 137.0 and 138.0 deg (700 seeds each) show clear spiral arms and gaps next to the even 137.5077 deg flower (looked at in stills, not a numerical claim).
* Fibonacci arms: with the golden angle the nearest neighbours of seed n are seeds n +- F (Fibonacci numbers). For the first 200 seeds, `verify_arms.py` gives: from n=60 on, 141/141 seeds have a neighbour at index distance 21 among their 4 nearest; from n=80 on, 121/121 have one at distance 34; 21 resp. 34 connected arms. With 900 seeds the rim shows 55/89 instead, so the on-screen flower for g5 has 200 seeds (label on screen: "first 200 seeds").
* Real sunflower heads usually show 34/55 or 55/89 spirals (general knowledge, not shown on screen); the narration only says Fibonacci numbers, "twenty-one one way, thirty-four the other".
