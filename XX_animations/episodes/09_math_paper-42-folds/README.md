# 09_math_paper-42-folds  (MATH BITES #7)

**Fold a 0.1 mm sheet of paper 42 times and it reaches farther than the Moon.** A 33-second Short (1080x1920, 30 fps, English narration, black background, no stickman).
Every fold doubles the thickness: `thickness(n) = 0.1 mm * 2^n`. Seven folds are a notebook (12.8 mm), ten a hand (10.2 cm), 23 taller than the Burj Khalifa (838.9 m), 30 beyond the edge of space (107.4 km), 42 folds 439,805 km - farther than the Moon (384,400 km). Punchline: "42 - the answer to life, the universe and everything" (Douglas Adams, The Hitchhiker's Guide to the Galaxy). Reality check: nobody has folded paper more than about 12 times (record: Britney Gallivan, 2002).

Picture: side view of a sheet folding three times, then a fold counter + live thickness readout (automatic unit) next to a **logarithmic** vertical axis (0.1 mm ... 100 000 km) with a glowing bar and reference markers that appear on the spoken words.

## Files
| File | What it is |
|---|---|
| `README.md` | this file |
| `WORKLOG.md` | all work steps: idea, facts, timing, design, commands, problems, final checks |
| `script.md` | narration table, storyboard, upload title/description/tags, fact notes (incl. the Douglas Adams source) |
| `voice_lines.json` | the five spoken lines (given, not regenerated) |
| `build_audio.py` | timeline, word-time estimate, events, sound design, mix; writes `timeline.json`, `audio/mix.wav`, `work/stems/*` |
| `scene.html`, `scene.js` | the animation (canvas, pure function of time) |
| `verify_numbers.py` | recomputes every number on screen (`work/logs/verify_numbers.log`) |
| `timeline.json` | generated: cue times, detected pauses, all events |
| `audio/voice/p1..p5.mp3`, `audio/mix.flac` | spoken lines, final mix (lossless) |
| `work/logs/` | `build_audio.log` (masking report), `render.log`, `stills.log`, `verify_numbers.log` |
| `work/checks/final_video.txt` | duration, resolution, loudness |
| `work/stems/*.mp3` | voice / sfx / music exactly as mixed |
| `work/stills/*.png`, `contact_sheet.png` | 12 evenly spaced frames |
| `work/MANIFEST.sha256` | checksums |
| `out/09_math_paper-42-folds.mp4` | the video |

Rebuild: `cd XX_animations && ./make.sh 09_math_paper-42-folds`.
