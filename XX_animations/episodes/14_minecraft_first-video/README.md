# 14 - My first video (Minecraft stickman, 23.5 s)

Very simple animation, ONE view (outside the hut): the oak door swings open, the stickman steps out of the dark doorway towards the viewer, walks to the side and says "Hi! This is my first video!" ... "Hmm. What do I have to say?" (thinking pose) ... "Uh... follow for more?" (shrug) ... "Pleeeease leave a like and a sub!" (begging, floating hearts, LIKE & SUBSCRIBE button).

Final video: `out/14_minecraft_first-video.mp4` (1080x1920, 30 fps, 23.54 s).

Files: `script.md`, `WORKLOG.md`, `voice_lines.json` + `audio/voice/{a1,a2,a3,a4}.mp3` (voice `verse`, OpenAI gpt_4o_mini_tts with per-line acting instructions), `build_audio.py` (timeline, events, sound -> `timeline.json`, `audio/mix.flac`, `work/stems`), `scene.html` / `scene.js` (animation), `textures.list` / `textures.js` / `assets/textures/**` (10 original textures), `work/` (logs incl. masking check, loudness check, stills, MANIFEST), `out/` (video).
Rebuild: `cd XX_animations && ./make.sh 14_minecraft_first-video`
