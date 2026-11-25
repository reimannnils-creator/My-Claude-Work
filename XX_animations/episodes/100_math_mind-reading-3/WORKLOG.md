# WORKLOG - Math Bites #42: I can read your mind - you got 3

## Idea
Interactive: think of a number, x2, +6, /2, minus your number (thinking timer bars), big 3 reveal + LIKE if it worked, why: x -> 2x -> 2x+6 -> x+3 -> 3, end: WHICH NUMBER DID YOU PICK? COMMENT IT + SUBSCRIBE for more tricks. 25.1 s.

## Facts
(2x + 6)/2 - x = 3 for every x (asserted with exact fractions in build_audio.py and in scene.js).

## Best time
Median views by start time (all shorts older than 36 h, Europe/Berlin): 16:30 = 1,541 (9 videos, incl. the 19.9k hit), 18:30 = 2,802 (2 videos), 16:00 = 1,430, 15:00 = 1,420, 17:30 = 1,284, 19:00 = 1,048, 18:00 = 836. Today 15/16/17/18/19 were taken, so MC -> 16:30, Math -> 18:30.

## Build
`python3 pipeline/fetch_voice.py <batch.json>`, `./make.sh 100_math_mind-reading-3`; masking check in `work/logs/build_audio.log`.
