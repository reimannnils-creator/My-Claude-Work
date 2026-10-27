# 08 - Gauss and 5050 (MATH BITES #6)

A 28 s Short (1080x1920, 30 fps, English narration, black background, no stickman). 1 + 2 + ... + 100 = 5050 by pairing the numbers (1+100, 2+99, 3+98, ... 50 pairs of 101), then the general formula n(n+1)/2 shown as a dot staircase of n = 10 that a rotated copy completes to a 10 x 11 rectangle (55). All numbers are computed in `scene.js` (the sum is also brute-forced and checked against 50 x 101).

## Files
| file | what |
|---|---|
| `voice_lines.json`, `audio/voice/h1..h5.mp3` | spoken lines (untouched) |
| `build_audio.py` | timeline, events from detected pauses, sound mix, masking check, stems |
| `scene.html`, `scene.js` | the animation |
| `script.md`, `WORKLOG.md` | script/storyboard/upload text, work record |
| generated: `timeline.json`, `audio/mix.flac`, `work/*`, `out/08_math_gauss-5050.mp4` | via `./make.sh 08_math_gauss-5050` |
