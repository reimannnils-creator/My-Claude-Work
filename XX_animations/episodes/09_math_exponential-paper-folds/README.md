# 09 - Exponential growth: fold a sheet of paper 42 times (MATH BITES #7)

A 38 s Short (1080x1920, 30 fps, English narration, black background, no stickman). The topic is **exponential growth**, the paper is the example: a 0.1 mm sheet doubles in thickness with every fold (x2), starts almost flat on a linear chart, then explodes. After 7 folds it is a notebook, after 10 a hand, after 23 taller than the Burj Khalifa, after 30 in space, and after only 42 folds the stack reaches past the Moon (439,805 km vs 384,400 km). Closing lesson: 2^42 = 4.4 trillion beats our (linear) intuition of 4.2 mm.

## Files
| file | what |
|---|---|
| `voice_lines.json`, `audio/voice/p1..p5.mp3` | spoken lines (final, untouched) |
| `build_audio.py` | timeline, events from the detected pauses, sound mix, masking check, stems (`A.export_stems`) |
| `scene.html`, `scene.js` | the animation (canvas, pure function of time; all numbers computed from `0.1 mm * 2^n`) |
| `verify_numbers.py` | checks every number and comparison shown on screen (log: `work/logs/verify_numbers.log`) |
| `script.md` | narration, storyboard table, upload title/description/tags, fact notes |
| `WORKLOG.md` | chronological work record (7 sections) |
| generated | `timeline.json`, `audio/mix.flac`, `work/logs/*`, `work/checks/final_video.txt`, `work/stems/*.mp3`, `work/stills/*` (+ `contact_sheet.png`), `work/MANIFEST.sha256`, `out/09_math_exponential-paper-folds.mp4` via `./make.sh 09_math_exponential-paper-folds` |
