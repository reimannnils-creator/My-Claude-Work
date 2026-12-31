# Script - 17 The Koch snowflake (Math Bites #10)

| id | voice | speed | line | length |
|---|---|---|---|---|
| c1 | river | 0.97 | Draw an equilateral triangle. Cut each side into three, and build a smaller triangle on the middle third. | 6.4 s |
| c2 | river | 0.97 | Repeat that, again and again. Every step makes the border one third longer. | 5.094 s |
| c3 | river | 0.97 | After thirty steps, the border is more than five thousand times as long as at the start, and it never stops growing. | 6.034 s |
| c4 | river | 0.97 | But the area stays small. It never exceeds one point six times the original triangle. The whole snowflake fits inside a circle. | 7.784 s |
| c5 | river | 0.97 | An endless border around a finite area. Follow for more. | 3.239 s |

## Storyboard (times from `timeline.json`)
* c1: frame 0 shows the finished snowflake which melts into a plain triangle; ticks cut each side into thirds; three bumps grow on the middle thirds (the removed thirds fade in red).
* c2 "AGAIN AND AGAIN": steps 2..6 appear one after another; readout "step n, border x.xx times the side", "x 4/3 each step".
* c3 "THE BORDER": counter step 0 -> 30 with the ratio (4/3)^n (x5,604 at 30), growth curve, then infinity.
* c4 "THE AREA": the snowflake (steps 0..6) over the triangle outline, gauge 1 -> 1.6 (area x triangle), then the enclosing circle closes.
* c5: snowflake + circle, "border: infinity", "area: 1.6 x", FOLLOW.

## Upload text
**Title:** The Koch snowflake: infinite border, finite area #shorts
**Description:** Add a triangle to every side, again and again: the border grows forever, the area stays below 1.6 times the original triangle. Follow for more Math Bites!
**Tags:** math, koch snowflake, fractal, infinity, shorts, math bites

## Fact notes (verified by script, see WORKLOG)
* Border after n steps = 3 x (4/3)^n side lengths; n=30 -> 16,799 side lengths = 5,604 x the original border (3 sides).
* Area after n steps = A0 (1 + 3/5 (1 - (4/9)^n)) -> 8/5 A0 = 1.6 A0.
* The snowflake fits in the circle through the three original triangle vertices (measured: the farthest point of the step-6 polygon is exactly at that radius).
