# 12 - Fishing for boots (Minecraft stickman, ~21 s)

A stickman sits on a dock and fishes. He only ever catches a pair of leather boots, throws them annoyed over his shoulder, and casts again - each cycle faster. "Two hours later." The camera pulls back and shows the mountain of boots behind him. "Maybe I should just buy a fish."

Final video: `out/12_minecraft_fishing-boots.mp4` (1080x1920, 30 fps, 21.03 s, -14.5 LUFS).

## Files in this folder
| file | what |
|---|---|
| `script.md` | narration, storyboard, upload text, fact notes |
| `WORKLOG.md` | every work step, problems and fixes, final checks |
| `voice_lines.json` | the 8 spoken lines (text, voice, speed, ElevenLabs file id, sha256, seconds) |
| `audio/voice/*.mp3` | f0, fl, fol = narrator (`sunny`); fb1-fb4, fe = stickman (`honey`) |
| `build_audio.py` | timeline + events + sound mix; writes `timeline.json`, `audio/mix.wav` (-> `mix.flac`), `work/stems/*` |
| `timeline.json` | generated: cue times and events (cast/bite/reel/hand/throw per catch, camera times) |
| `scene.html`, `scene.js` | the animation (canvas, pure function of `t`) |
| `textures.list`, `textures.js`, `assets/textures/**` | the 11 Minecraft textures used (originals, 1.21.11) |
| `audio/mix.flac` | final mix, lossless |
| `work/logs/*.log` | build_audio (masking check), render, stills, textures |
| `work/checks/final_video.txt` | duration / resolution / loudness of the mp4 |
| `work/stems/*.mp3` | voice, sfx, music as mixed |
| `work/stills/*.png`, `contact_sheet.png` | 12 evenly spaced frames |
| `work/MANIFEST.sha256` | checksums of every file |
| `out/12_minecraft_fishing-boots.mp4` | the video |

Rebuild everything: `cd XX_animations && ./make.sh 12_minecraft_fishing-boots`
