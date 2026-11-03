# WORKLOG - Comment short: limit of stacking blocks (@ibrahimakhmad-j7o)

## 1. Idea & hook
A concrete number as the answer.

## 2. Facts & numbers
Overworld build range since 1.18: Y -64 .. 319, i.e. 384 blocks (asserted in scene.js); the in-game message reads "Height limit for building is 319 blocks".

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Climb from the start of "Block by block", top block 319 at "nineteen,", refusal on "the game says no", message on its sentence, diagram from "The world is...".

## 4. Visual design
Block scale 60 px per block, stickman 2 blocks tall (scale B*2/222), sky gradient, clouds, textured pillar, diagram with texture patterns.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, speed 1.05, voice spark (ElevenLabs) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 38_minecraft_comment-stack-limit --stills <times> --out /tmp/s
./make.sh 38_minecraft_comment-stack-limit
```

## 6. Problems & fixes
* Stickman was out of scale to the pillar -> scaled to 2 blocks.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all effects below -16 dB under speech.
* Loudness: `work/checks/final_video.txt`; 25.17 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 5.5, 9, 11.5, 13, 15, 16, 18, 21, 22.5, 23.5 s, and the contact sheet.
* Open: not listened to by a human.
