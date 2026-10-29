# Script - 16 The birthday paradox (Math Bites #9)

| id | voice | speed | line | length |
|---|---|---|---|---|
| b1 | river | 0.97 | How many people must be in a room, before two of them probably share a birthday? | 4.18 s |
| b2 | river | 0.97 | Not three hundred sixty-five. Not even one hundred eighty-three. Only twenty-three. | 4.31 s |
| b3 | river | 0.97 | It is not about people, it is about pairs. Twenty-three people form two hundred fifty-three pairs, and every pair is a chance. | 8.124 s |
| b4 | river | 0.97 | With twenty-three people, the chance is fifty point seven percent. With fifty, ninety-seven percent. With seventy, ninety-nine point nine. | 8.202 s |
| b5 | river | 0.97 | Our intuition counts people. Probability counts pairs. Follow for more. | 4.833 s |

## Storyboard (times from `timeline.json`)
* b1 "SAME BIRTHDAY?": people (coloured dots, colour = birthday) walk into a room one by one; their birthdays are ticks on a 365-day colour bar. Counter "n people".
* b2 "HOW MANY?": 365 (struck out in red), 183 (struck out), then a big yellow 23.
* b3 "PAIRS": the same 23 people on a circle; 253 chords appear while the counter runs 0 -> 253 pairs; one real match is highlighted (same day).
* b4 "CHANCE OF A MATCH": the curve P(n), markers at 23 (50.7 %), 50 (97.0 %), 70 (99.9 %).
* b5 "PEOPLE VS PAIRS": bars 23 vs 253, FOLLOW pill.

## Upload text
**Title:** The birthday paradox: why 23 people are enough #shorts
**Description:** In a room of just 23 people there is a 50.7% chance that two share a birthday - because 23 people form 253 pairs. Follow for more Math Bites!
**Tags:** math, birthday paradox, probability, shorts, math bites, counterintuitive

## Fact notes (verified by script, see WORKLOG section 2)
* P(match among n people) = 1 - 365!/((365-n)! 365^n), 365 equally likely days, leap days ignored: n=23 -> 50.73 %, n=50 -> 97.04 %, n=70 -> 99.92 %.
* Pairs = n(n-1)/2: 23 -> 253, 50 -> 1225.
