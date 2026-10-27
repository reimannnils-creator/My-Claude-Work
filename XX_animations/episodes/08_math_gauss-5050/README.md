# 08 - Gauss and 5050 (MATH BITES #6)

A 35.3 s Short (1080x1920, 30 fps, English narration, black background, no stickman). Hook: a running-sum ticker adds 1+2+3+... the slow way (stopwatch: 1 number per second, 100 numbers = 1 min 40 s). Young Gauss beats the class in seconds: write 1..100 as a yellow staircase, a blue copy backwards, the two staircases fit into a 100 x 101 rectangle, every column is 101, the area is 10100, half of it is 5050. Finale: "your turn" with 1..1000 (3-2-1 countdown, 1000 x 1001 / 2 = 500500) and the FOLLOW pill.

## Files
| file | what |
|---|---|
| `voice_lines.json`, `audio/voice/h1..h5.mp3` | spoken lines (final, untouched) |
| `build_audio.py` | timeline, events from detected pauses, ticker times, sound mix, masking check, stems, limiter |
| `scene.html`, `scene.js` | the animation (canvas, pure function of time; all numbers from computed sums) |
| `script.md`, `WORKLOG.md` | script/storyboard/upload text/fact notes, work record |
| generated: `timeline.json`, `audio/mix.flac`, `work/*` (logs, checks, stems, stills, MANIFEST.sha256), `out/08_math_gauss-5050.mp4` | via `./make.sh 08_math_gauss-5050` |
