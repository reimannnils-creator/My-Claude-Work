# 13 - Pickaxe tiers, ranked (Minecraft stickman, ~21.6 s)

Only pickaxes. The stickman mines the matching block with each tier: wooden -> log, stone -> stone, copper -> copper ore, iron -> iron ore, diamond -> diamond ore, netherite -> ancient debris in the Nether. Hard cuts between tiers; a tier strip at the top fills up. Last: the golden pickaxe on gold ore - nothing drops. "Why? I mean... what is this?!" Payoff: gold tools mine like wood - the golden pickaxe slides into the wooden slot ("GOLD = WOOD TIER").

Final video: `out/13_minecraft_pickaxe-tiers.mp4` (1080x1920, 30 fps, 21.57 s, -14.6 LUFS).

## Files in this folder
| file | what |
|---|---|
| `script.md` | narration, storyboard, upload text, fact notes |
| `WORKLOG.md` | every work step, problems and fixes, final checks |
| `voice_lines.json` | the 10 spoken lines (text, voice, speed, ElevenLabs file id, sha256, seconds) |
| `audio/voice/*.mp3` | t0, tw, ts, tc, ti, td, tn, tg, te = narrator (`sunny`); tq = stickman (`honey`) |
| `build_audio.py` | timeline + events + sound mix; writes `timeline.json`, `audio/mix.wav` (-> `mix.flac`), `work/stems/*` |
| `timeline.json` | generated: cue times and events (tier starts, hits, breaks, pick-ups, slot reveals, slide) |
| `scene.html`, `scene.js` | the animation (canvas, pure function of `t`) |
| `textures.list`, `textures.js`, `assets/textures/**` | the 35 Minecraft textures used (originals, 1.21.11) |
| `audio/mix.flac` | final mix, lossless |
| `work/logs/*.log` | build_audio (masking check), render, stills, textures |
| `work/checks/final_video.txt` | duration / resolution / loudness of the mp4 |
| `work/stems/*.mp3` | voice, sfx, music as mixed |
| `work/stills/*.png`, `contact_sheet.png` | 12 evenly spaced frames |
| `work/MANIFEST.sha256` | checksums of every file |
| `out/13_minecraft_pickaxe-tiers.mp4` | the video |

Rebuild everything: `cd XX_animations && ./make.sh 13_minecraft_pickaxe-tiers`
