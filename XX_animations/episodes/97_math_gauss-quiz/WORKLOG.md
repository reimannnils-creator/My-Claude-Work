# WORKLOG - Math Bites #41: Add 1 to 100 in 5 seconds (Gauss quiz)

## Idea & hook
Interactive puzzle with a 5-second countdown over the grid 1..100, then Gauss's pairing trick (1+100, 2+99, ... all 101), 50 x 101 = 5050, comment question, and the new reason-based ask: LIKE if you knew the trick, SUBSCRIBE for a new puzzle every day.

## Facts
1 + 2 + ... + 100 = 5050 = 50 x 101 (asserted in build_audio.py and scene.js). The Gauss school story is told as a legend ("Legend says").

## Timing / checks
Event times from the voice pauses (`build_audio.py` -> `timeline.json`); masking check in `work/logs/build_audio.log` (all lines <= -9 dB); stills + contact sheet checked; loudness -14 LUFS target.

## Build
`python3 pipeline/fetch_voice.py <batch.json>` then `./make.sh 97_math_gauss-quiz`.
