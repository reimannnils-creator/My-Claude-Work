# WORKLOG - Never walk on powder snow without leather boots

## 1. Idea & hook
A real tip with a visible consequence.

## 2. Facts & numbers
In Java Edition powder snow lets entities sink, freezes them (damage over time, frozen heart icons, frost overlay) and only leather boots allow walking on top; you cannot jump out without climbing items.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Label on "powder snow", sink on "You sink.", freeze on "You freeze.", boots on "Leather boots.", second run on "you walk right on top".

## 4. Visual design
Snow/dirt blocks 130 px, sky, original textures (snow, powder snow, leather boots + overlay tinted brown, hearts incl. frozen), blue frost vignette.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub gpt_4o_mini_tts (with delivery instructions), voice cedar -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 41_minecraft_powder-snow --stills <times> --out /tmp/s
./make.sh 41_minecraft_powder-snow
```

## 6. Problems & fixes
* First layout too small -> block size 130.
* A dropped declaration broke the script -> fixed.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all effects below -14 dB under speech.
* Loudness: `work/checks/final_video.txt`; 18.29 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.8, 2.3, 3.8, 5.3, 6.9, 8.4, 9.9, 11.4, 13.0, 14.5, 16.0, 17.5 s, and the contact sheet.
* Open: not listened to by a human.
