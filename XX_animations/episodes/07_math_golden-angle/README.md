# 07 - The golden angle (MATH BITES #5)

A 21 s Short (1080x1920, 30 fps, English narration, black background, no stickman), second, much simpler version. ONE big sunflower made of 700 dots. Seed n sits at radius c*sqrt(n) and angle n*alpha; only alpha changes. 137.5 degrees gives a perfect flower, a quarter turn (90 degrees) gives four lines with big empty gaps, and the angle number gliding from 90 to 137.5 closes the gaps. Punchline: "the golden angle", FOLLOW.

## Files
| file | what |
|---|---|
| `voice_lines.json`, `audio/voice/g1..g4.mp3` | spoken lines (untouched) |
| `build_audio.py` | timeline, events from detected pauses, sound mix, masking check, stems |
| `scene.html`, `scene.js` | the animation (flower computed every frame from alpha) |
| `script.md`, `WORKLOG.md` | script/storyboard/upload text/fact notes, work record |
| generated: `timeline.json`, `audio/mix.flac`, `work/*` (logs, checks, stems, stills, MANIFEST.sha256), `out/07_math_golden-angle.mp4` | via `./make.sh 07_math_golden-angle` |
