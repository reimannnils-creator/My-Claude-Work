# WORKLOG - Happy ghast (comment by @GardoGang)

## 1. Idea & hook
The first frames show the viewer's own comment, then the stickman walks into a lonely blue valley. One story: a rescued dried ghast becomes a rideable happy ghast. Payoff: flying together into the sunset.

## 2. Facts & numbers
Game facts used: a dried ghast is a block (1.21.6) that hydrates in four stages next to water and then hatches into a baby happy ghast; happy ghasts grow up and can be ridden with a harness; there is no water in the Nether (water evaporates), which is why the stickman takes the block through a portal first. The dried ghast model is built from the original block-model JSON (element positions and uv values), mirrored by 180 degrees so that its north face looks at the viewer. The comment text is quoted exactly as written.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
k1 is split into three bubbles at its two pauses; the stop and the "!" hang on the first word of k2; kneeling, petting and picking up hang on the two pauses of k3. After k3 there is a silent 3.4 s gap: walk to the portal, step in, portal wipe, step out, walk to the pond. The block is placed on "Water."; the silent gap after k4 holds the four hydration stages (sky warms up); the shake starts 0.7 s before k5 and the hatch pops after "It's". Growth starts after k6, the model switches to the adult just before k7; harness at the start of k8, the jump begins when it ends, the flight fills the silent gap before k9. FOLLOW hangs on the last pause.

## 4. Visual design
Portrait frame filled with tall basalt cliffs (Nether) and trees / hills (Overworld); 150 px blocks, stickman scale 1.36, ghast 18 px per texel (576 px adult cube), dried ghast 11 px per unit; portal drawn frontal (4x5 obsidian frame, 2x3 swirl) - he walks into / out of the screen (scale 1 -> 0.55, fade); overworld sky crossfades from day to sunset while the camera rises 700 px and pans 760 px; credit at y=1560 in the Minecraft font, 85 % opacity.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub gpt_4o_mini_tts, voice cedar -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 24_minecraft_happy-ghast --stills <times> --out /tmp/s
./make.sh 24_minecraft_happy-ghast
```

## 6. Problems & fixes
* First version had the pond (and a water bucket) in the Nether and showed the dried ghast as a raw textured cube -> new story with a portal, water only in the Overworld, and the dried ghast built from the real block model (body + tentacle pads).
* mc3d.js needed per-face textures and mirrored uv rectangles for the block model (added).
* Pond tiles looked grey -> blue underlay and highlight.
* Sound masking: footsteps, hatch sparkle and growth pops hit speech -> moved into pauses / after the words.
* Loudness only -15.2 LUFS (long quiet passages), still inside the usual range.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest effect under speech is -10.0 dB (k3), all others -13 dB or lower.
* Loudness: `work/checks/final_video.txt`; 37.22 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.8-2.5, 4.6, 5.9, 7.0-7.4, 9.0, 10.6-10.8, 11.9, 12.5, 13.4, 13.9, 14.5, 15.2, 16.0-17.6, 18.8, 19.6, 21.2-22.8, 24.0-26.5, 28.3, 29.5, 31.0-35.5 s and the 12-frame contact sheet, and the contact sheet.
* Open: not listened to by a human.
