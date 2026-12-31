# WORKLOG - Comment short: hunger and saturation of food (@galaxyTABA8-e4e)

## 1. Idea & hook
Jingle + the viewer's own words; the numbers fill visually.

## 2. Facts & numbers
Java Edition 1.21: hunger points (2 = one drumstick) and saturation = hunger x saturation modifier x 2: steak/cooked porkchop 8 x 0.8 x 2 = 12.8, golden apple 4 x 1.2 x 2 = 9.6, bread 5 x 0.6 x 2 = 6.0, apple 4 x 0.3 x 2 = 2.4, melon slice 2 x 0.3 x 2 = 1.2 (asserted in scene.js). "Watermelon" in the comment = melon slice (what you eat); "cooke pork" = cooked porkchop.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Per item: card on the name, eating on the end of the name, hunger bar filling at the start of "N drumsticks", saturation bar at the start of the saturation number (all from detected pauses, build_audio.py).

## 4. Visual design
Deepslate background, mcText titles, original item and HUD textures (food_full/half/empty), yellow saturation bar, white stickman biting with item crumbs, karaoke captions.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, speed 1.05, voice spark (ElevenLabs) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 36_minecraft_comment-food-saturation --stills <times> --out /tmp/s
./make.sh 36_minecraft_comment-food-saturation
```

## 6. Problems & fixes
* First version used the explosion helper for the bite (fire everywhere) -> small item crumbs instead.
* Quote overflowed the card -> wrapped to 4 lines.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all effects below -15 dB under speech.
* Loudness: `work/checks/final_video.txt`; 31.07 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 1, 3, 5, 7, 9.5, 10.8, 11.8, 12.6, 14.8, 19.5, 24, 28.5, 29.8 s, and the contact sheet.
* Open: not listened to by a human.
