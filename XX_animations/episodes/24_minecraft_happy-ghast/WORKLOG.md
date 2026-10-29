# WORKLOG - Happy ghast (comment by @GardoGang)

## 1. Idea & hook
The first frames show the viewer's own comment, then the stickman walks into a lonely blue valley. One story: a rescued dried ghast becomes a rideable happy ghast. Punchline/payoff: flying together into the sunset.

## 2. Facts & numbers
Game facts used: a dried ghast is a block (added in 1.21.6) that hydrates in four stages next to water and then hatches into a baby happy ghast; happy ghasts grow up and can be ridden with a harness. Minutes the real process takes are not stated in the video ("LATER..."). The comment text is quoted exactly as written. The dried ghast block is drawn as a 16x16x16 box whose six faces are the original block textures (north face changes per hydration stage).

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
k1 is split into three bubbles at its two pauses; the stop and the "!" hang on the first word of k2; kneeling, petting and picking up hang on the two pauses of k3; the block is placed on "Water." and the water is poured after the pause before "Please work." The silent gap after k4 holds the four hydration stages; the shake starts 0.7 s before k5 and the hatch pops after "It's". The growth starts after k6, the model switches to the adult just before k7; the harness appears at the start of k8, the jump begins when it ends and the flight fills the silent gap before k9. FOLLOW hangs on the last pause.

## 4. Visual design
Portrait frame filled with tall basalt cliffs at both edges, two parallax layers of basalt spikes, drifting soul ash, cold fog and a vignette; 150 px blocks, stickman scale 1.36, ghast 18 px per texel (576 px adult cube); the sky crossfades from the valley teal to a sunset (square pixel sun) while the camera rises 700 px and pans 760 px; the credit sits at y=1560 in the Minecraft font, 85 % opacity.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub gpt_4o_mini_tts, voice cedar -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 24_minecraft_happy-ghast --stills <times> --out /tmp/s
./make.sh 24_minecraft_happy-ghast
```

## 6. Problems & fixes
* First version was too small and left 55 % of the frame empty -> bigger blocks / characters, cliffs and ash particles.
* Sound masking: footsteps, hatch sparkle and growth pops hit speech -> moved into pauses / after the words (final report below).
* The ghast hovered too high to be mounted -> shorter tentacles, hover height 910 px and a big comic jump arc.
* FOLLOW button overlapped the flying ghast -> moved to y=1130.
* Loudness only -15.2 LUFS (long quiet passages with low effects), still inside the usual range.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest effect under speech is -10.0 dB (k3), all others -13 dB or lower (k7 / k8 / k9: none under speech).
* Loudness: `work/checks/final_video.txt`; 35.22 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.8, 1.5, 2.5, 4.6, 5.9, 7.4, 9.0, 10.6, 11.9, 12.9, 14.0, 15.5, 16.7, 17.6, 18.8, 19.6, 20.2, 21.0, 21.5, 22.8, 24.0, 25.0, 26.2, 27.0, 28.4, 29.8, 31.5, 33.0, 33.5, 34.8 s, and the contact sheet.
* Open: not listened to by a human.
