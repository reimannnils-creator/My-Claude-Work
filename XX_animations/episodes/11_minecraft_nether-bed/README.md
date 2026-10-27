# 11 - Sleeping in the Nether (Minecraft stickman, ~15 s)

A stickman carries a bed into the Nether, places it, says "Good night!", falls asleep - and the bed explodes.
Narrator tip at the start ("find a safe place to sleep"), the real rule as punchline ("Beds explode in the Nether").

Final video: `out/11_minecraft_nether-bed.mp4` (1080x1920, 30 fps, 14.97 s, -14.1 LUFS).

## Files in this folder
| file | what |
|---|---|
| `script.md` | narration, storyboard, upload text, fact notes |
| `WORKLOG.md` | every work step, problems and fixes, final checks |
| `voice_lines.json` | the 3 spoken lines (text, voice, speed, ElevenLabs file id, sha256, seconds) |
| `audio/voice/{n1,b1,n2}.mp3` | the spoken lines (n1/n2 `sunny` = narrator, b1 `honey` = stickman) |
| `build_audio.py` | timeline + events + sound mix; writes `timeline.json`, `audio/mix.wav` (-> `mix.flac`), `work/stems/*` |
| `timeline.json` | generated: cue times and all events (single source of truth for picture and sound) |
| `scene.html`, `scene.js` | the animation (canvas, pure function of `t`) |
| `textures.list`, `textures.js`, `assets/textures/**` | the 8 Minecraft textures used (originals, 1.21.11) |
| `audio/mix.flac` | final mix, lossless |
| `work/logs/*.log` | build_audio (masking check), render, stills, textures |
| `work/checks/final_video.txt` | duration / resolution / loudness of the mp4 |
| `work/stems/*.mp3` | voice, sfx, music as mixed |
| `work/stills/*.png`, `contact_sheet.png` | 12 evenly spaced frames |
| `work/MANIFEST.sha256` | checksums of every file |
| `out/11_minecraft_nether-bed.mp4` | the video |

Rebuild everything: `cd XX_animations && ./make.sh 11_minecraft_nether-bed`
