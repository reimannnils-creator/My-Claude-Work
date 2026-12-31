# 15 - Shift-click crafting (Minecraft, original crafting-table GUI, 16.2 s)

The original Minecraft crafting-table container (texture `gui/container/crafting_table.png`, slot positions as in the game). He crafts a diamond sword, axe, shovel and hoe, then drags his remaining 56 diamonds over the top row and his 57 sticks over the middle/bottom slots of the pickaxe recipe and shift-clicks the result: Minecraft crafts as many pickaxes as the ingredients allow - 18 pickaxes, 54 diamonds gone ("Wait... where did all my diamonds go?!").

Final video: `out/15_minecraft_shift-craft.mp4` (1080x1920, 30 fps, 16.233333 s, -14.7 LUFS).

Files: `script.md`, `WORKLOG.md`, `voice_lines.json` + `audio/voice/s1..s5.mp3`, `build_audio.py` (timeline, events, sound -> `timeline.json`, `audio/mix.flac`, `work/stems`), `scene.html` / `scene.js` (the GUI simulation), `textures.list` / `textures.js` / `assets/textures/**` (9 original textures), `work/` (logs incl. masking check, loudness check, stills, MANIFEST), `out/`.
Rebuild: `cd XX_animations && ./make.sh 15_minecraft_shift-craft`
