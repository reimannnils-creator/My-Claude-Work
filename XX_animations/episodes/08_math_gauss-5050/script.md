# Episode 08 - Math Bites #6: "Gauss and 5050"

Length 35.30 s, 1080x1920, 30 fps. Voice: ElevenLabs `river`, speed 0.97 (h1..h5, final). No stickman.

## Narration and storyboard
| id | time (s) | line | picture |
|---|---|---|---|
| h1 | 0.9 | Add the numbers from one to one hundred. How long would that take you? | task "1 + 2 + 3 + ... + 100"; ticker: "a + n =" and a big running sum (1, 3, 6, 10, 15 ... speeding up, 27 terms = 378), progress bar n of 100, stopwatch 00:n at 1 number per second; red "all 100 numbers: 1 min 40 s" after "take you" |
| h2 | 5.2 | A teacher gave this task to a class, hoping for a quiet hour. Nine-year-old Gauss answered in seconds. | teacher + 4x4 pupils (head and shoulders, not stickmen), clock hand sweeps one hour ("1 hour"); then "GAUSS, age 9", fast stopwatch stops at "3 s", "answer: ?" |
| h3 | 11.7 | His trick: write the numbers twice, the second row backwards. Every column adds up to one hundred one. | "GAUSS'S TRICK"; yellow staircase 1..100 (bar height = number), blue copy, blue row mirrors to 100..1, every yellow bar drops onto its blue partner -> rectangle; "EVERY COLUMN": green sweep, samples 1+100, 2+99, 3+98, 50+51, 99+2, 100+1 = 101, big "101" |
| h4 | 17.7 | One hundred columns make ten thousand one hundred. That counts everything twice, so take half: five thousand fifty. | rectangle stretches to 100 wide x 101 tall with brackets, heading "100 x 101 = 10100", labels "1 + 2 + ... + 100" (yellow half) and "100 + ... + 2 + 1" (blue half), "2 x sum = 10100", "10100 / 2", blue half fades, 5050 counts up with a ring |
| h5 | 24.6 | Now you try: one to one thousand. A thousand times one thousand and one, divided by two: five hundred thousand five hundred. Follow for more. | "YOUR TURN", "1 + 2 + ... + 1000", countdown 3-2-1, "1000 x 1001", "1001000 / 2 =", 500500 counts up with a ring, FOLLOW pill |

## Upload
**Title:** `How 9-year-old Gauss added 1 to 100 in seconds #shorts`

**Description:** Add 1 + 2 + 3 + ... + 100 - the slow way takes minutes, Gauss's trick takes seconds: write the numbers twice, the second row backwards, every column adds up to 101, 100 columns make 10100, half of that is 5050. Now try 1 to 1000: 1000 x 1001 / 2 = 500500.
#math #gauss #maths #trick #shorts

**Tags:** gauss, 5050, sum of 1 to 100, arithmetic series, math trick, math shorts, mental math

## Fact notes
* 1 + 2 + ... + 100 = 100 x 101 / 2 = 5050; 1 + ... + 1000 = 1000 x 1001 / 2 = 500500 (checked in WORKLOG section 2 and again inside `scene.js`, which throws if the sums differ).
* The Gauss story (a teacher sets 1..100 to keep a class busy, the schoolboy Carl Friedrich Gauss answers almost at once) is a well-known anecdote, probably embellished: it comes from a biography written after his death, details such as his age, the exact task and the time it took vary between tellings. The video states it as a story.
* "3 s" on the stopwatch and "1 hour" on the clock are illustrative (the narration only says "seconds" and "a quiet hour"). "1 min 40 s" is computed: 100 numbers at 1 number per second.
* The picture is the classic visual proof: two copies of the staircase 1..100, one rotated by 180 degrees, fit into a rectangle 100 wide and 101 tall. Bars are drawn with a width of 7 px per column; the height unit is 3.5 px while the two rows are separate and 6.5 px in the rectangle (the stretch happens during "One hundred columns").
