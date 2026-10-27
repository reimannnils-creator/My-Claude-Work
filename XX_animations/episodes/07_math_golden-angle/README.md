# 07_math_golden-angle  (MATH BITES #5)

**Why do sunflower seeds turn by exactly 137.5 degrees?** A 43-second Short (1080x1920, 30 fps, English narration, black background, no stickman).
Vogel's model puts seed `n` at radius `c*sqrt(n)` and angle `n*alpha`. Simple fractions of a turn (1/3, 1/2, 1/4) leave empty spokes; the golden angle `360/phi^2 = 137.5077...` is as far from every simple fraction as an angle can be, so the seeds pack evenly, and the spiral arms you can count are Fibonacci numbers (21 one way, 34 the other).

Everything on screen is computed in `scene.js` (seed positions, phi, 137.5077, arm colouring); the picture is a pure function of time driven by `timeline.json`.

## Files
| File | What it is |
|---|---|
| `README.md` | this file |
| `WORKLOG.md` | all work steps: idea, facts, timing, design, commands, problems, final checks |
| `script.md` | narration table, storyboard, upload title/description/tags, fact notes |
| `voice_lines.json` | the six spoken lines (text, voice `river`, speed, ElevenLabs file id, sha256, seconds) - given, not regenerated |
| `build_audio.py` | timeline (`SEQUENCE`), word-time estimate, events, sound design, mix; writes `timeline.json`, `audio/mix.wav`, `work/stems/*` |
| `scene.html`, `scene.js` | the animation (canvas, pure function of time) |
| `verify_arms.py` | numeric check that colouring by `n mod 21` / `n mod 34` gives 21 / 34 spiral arms for the 200 seeds used (`python3 verify_arms.py 200`) |
| `timeline.json` | generated: cue times of every voice line, detected pauses, all events |
| `audio/voice/g1..g6.mp3` | the spoken lines; `audio/mix.flac` the final mix (lossless) |
| `work/logs/` | `build_audio.log` (masking report), `render.log`, `stills.log`, `verify_arms.log` |
| `work/checks/final_video.txt` | duration, resolution, loudness of the delivered file |
| `work/stems/*.mp3` | voice / sfx / music exactly as mixed |
| `work/stills/*.png`, `contact_sheet.png` | 12 evenly spaced frames |
| `work/MANIFEST.sha256` | checksums of every file |
| `out/07_math_golden-angle.mp4` | the video |

Rebuild: `cd XX_animations && ./make.sh 07_math_golden-angle` (previews: `./make.sh 07_math_golden-angle --stills 2,9,25 --out /tmp/x`).
