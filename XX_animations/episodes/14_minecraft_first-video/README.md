# 14 - My first video (Minecraft stickman, 12.9 s)

Very simple animation: the stickman walks up to an oak door, opens it, steps through (shrinking into the dark doorway), hard cut to a room, he comes out of the door, walks to the middle and says "Hi! This is my first video!" ... "Hmm. What do I have to say?" (thinking pose) ... "Uh... follow for more?" (shrug + FOLLOW button).

Final video: `out/14_minecraft_first-video.mp4` (1080x1920, 30 fps, 12.93 s, -13.9 LUFS).

Files: `script.md`, `WORKLOG.md`, `voice_lines.json` + `audio/voice/{a1,a2,a3}.mp3` (voice `honey`), `build_audio.py` (timeline, events, sound -> `timeline.json`, `audio/mix.flac`, `work/stems`), `scene.html` / `scene.js` (animation), `textures.list` / `textures.js` / `assets/textures/**` (10 original textures), `work/` (logs incl. masking check, loudness check, stills, MANIFEST), `out/` (video).
Rebuild: `cd XX_animations && ./make.sh 14_minecraft_first-video`
