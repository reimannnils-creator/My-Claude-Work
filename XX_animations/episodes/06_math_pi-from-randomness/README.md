# 06 - Pi from randomness (MATH BITES #4)

A 35 s Short (1080x1920, 30 fps, English narration, black background, no stickman). Random darts are thrown at a unit square with a quarter circle; 4 x (darts inside) / (all darts) approaches pi. All numbers on screen (counts, estimates, plot) are computed from one seeded dart list (engine `rng(9)`, 20000 darts).

## Files
| file | what |
|---|---|
| `voice_lines.json`, `audio/voice/z1..z6.mp3` | the spoken lines (generated earlier, untouched) |
| `build_audio.py` | timeline from the voice clips, events from detected pauses, sound mix, masking check, stems |
| `scene.html`, `scene.js` | the animation (pure function of time) |
| `script.md` | narration, storyboard, upload texts, fact notes |
| `WORKLOG.md` | every work step, problems and fixes, final checks |
| generated: `timeline.json`, `audio/mix.flac`, `work/logs/*`, `work/checks/final_video.txt`, `work/stems/*.mp3`, `work/stills/*`, `work/MANIFEST.sha256`, `out/06_math_pi-from-randomness.mp4` | via `./make.sh 06_math_pi-from-randomness` |
