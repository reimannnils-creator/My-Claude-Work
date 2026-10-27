# Episode 07 - Math Bites #5: "The golden angle"

Length 21.07 s (mp4 21.10 s), 1080x1920, 30 fps. Voice: ElevenLabs `river`, speed 0.97. No stickman.

## Narration and storyboard
| id | time (s) | line | picture |
|---|---|---|---|
| g1 | 0.3 | Why does a sunflower look so perfect? | frame 0: yellow "137.5 deg" and a flower of 380 seeds that keeps growing to 700 (seed by seed); row "turn per seed" |
| g2 | 3.1 | Each new seed turns by the same angle. Turn a quarter circle, and the seeds line up in four lines, with big gaps. | flower folds in, number turns red "90 deg"; zoomed in: seeds 1..8 appear one by one, numbered, a blue arc shows each 90 deg turn; zoom out, flower regrows into 4 straight arms; red wedges + "gaps" |
| g3 | 10.5 | Try one hundred thirty seven point five degrees, and the seeds fill every gap. | the angle number glides 90.0 -> 137.5 (computed per frame), the flower morphs through all the swirls; number turns green, "no gaps" |
| g4 | 15.6 | It is called the golden angle. Nature found it. Follow for more. | number grows (yellow), title "the golden angle", flower shrinks, FOLLOW pill |

## Upload
**Title:** `The Golden Angle: why sunflower seeds never leave gaps #shorts`

**Description:** Every new seed turns by the same angle. Turn a quarter circle (90 degrees) and the seeds pile up in four lines with big gaps. Turn 137.5 degrees - the golden angle - and the seeds fill every gap. Nature found it.
#math #goldenangle #sunflower #nature #shorts

**Tags:** golden angle, 137.5 degrees, sunflower, phyllotaxis, nature math, spiral, math shorts

## Fact notes
* Golden angle = 360 degrees / phi^2 = 137.5077 degrees (also 360*(1 - 1/phi)). Check:
```
python3 -c "import math; p=(1+5**.5)/2; print(360/p**2, 360*(1-1/p), 360*(3-math.sqrt(5))/2)"
137.50776405003785 137.50776405003788 137.50776405003785
```
* The scene uses alpha = 137.50776 degrees (label rounded to 137.5) and the position rule r = c*sqrt(n), angle = n*alpha (Vogel's model), 700 seeds, outer radius 330 px.
* Four lines at 90 degrees / gaps vs. golden angle (700 seeds, seed n at n*alpha mod 360; computed in Python):
```
90 distinct directions (n=1..700): 4 | largest empty angle among the outer 100 seeds: 90.0 deg
137.5078 distinct directions (n=1..700): 700 | largest empty angle among the outer 100 seeds: 4.7 deg
```
* The morph in g3 is the real flower for every intermediate angle (only a short 5-frame temporal blend smooths the very fast sweep, see WORKLOG).
* "Nature found it" is a general statement: real sunflowers and many plants have seed/leaf angles very close to 137.5 degrees (not measured here).
