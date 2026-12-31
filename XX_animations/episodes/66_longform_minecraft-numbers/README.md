# 66_longform_minecraft-numbers - 10 Minecraft numbers you need to know (longform, 16:9, 8:02)

First longform video of the channel (idea 1 of `LONGFORM_IDEAS.md`). Ten chapters, each one a number every player should know, explained by the Stick on a landscape stage with a board / diagram, a "pro tip" card and a joke:
1. pickaxe durability (gold 32, wood 59, stone 131, iron 250, diamond 1,561, netherite 2,031; Unbreaking III = x4) - 2. hits to kill a zombie per sword (and the cruel 0.32 health) - 3. furnace fuel (items smelted per fuel) - 4. obsidian break time (9.4 s / 8.35 s / 2.25 s, portal = 94 s) - 5. fall damage (3 free blocks, 23 = dead, water) - 6. food (hunger + saturation) - 7. diamonds at Y -59 - 8. day and night (20 real minutes, 24,000 ticks) - 9. experience (level 30 = 1,395 points) - 10. inventory space (36 slots, 2,304 blocks, shulker boxes).
Every number is computed from the Java Edition rules in `build_audio.py` and asserted (damage formula, break-time formula, smelting ticks, XP formulas).

Final video: `out/66_longform_minecraft-numbers.mp4` (1920x1080, 30 fps, 482.73 s = 8:02, -14.5 LUFS, peak -0.5 dBFS, 46 MB), thumbnail `out/thumbnail.png` (1280x720), upload text `UPLOAD.md`.

Files: `script_plan.py` (+ generated `script.md`), `voice_map.txt` + `voice_lines.json` + `audio/voice/*.mp3` (voices `sunny` narrator + `honey` Stick), `build_audio.py` (timeline, facts, events, sound mix), `format.json` (landscape), `textures.list`, `scene.html` + `scene_a.js` / `scene_b.js` / `scene_c.js`, `work/` (logs incl. masking check, loudness check, stills, MANIFEST), `out/`.
Pipeline additions for longform: `pipeline/longkit.js` (panels, boards, chapter cards, countdown, end screen), `pipeline/longlib.py` (sentence timing inside a voice chunk, long music), `pipeline/voice_batch.py` (download all voice chunks), `pipeline/longdocs.py` (script.md + chapter list).
Rebuild: `cd XX_animations && ./make.sh 66_longform_minecraft-numbers` (about 12 minutes on the cloud container).
