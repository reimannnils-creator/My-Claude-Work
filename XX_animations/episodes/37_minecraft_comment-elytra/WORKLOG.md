# WORKLOG - Comment short: Elytra (@ibrahimakhmad-j7o)

## 1. Idea & hook
Real elytra damage mechanic as the punchline.

## 2. Facts & numbers
Build limit 319 (tower top), ground at Y 64 = 255 blocks of fall; elytra damage from flying into a wall is "kinetic energy" damage in the game ("experienced kinetic energy"). Speeds are stylised.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Jump on "Jump", wings open 1.15 s into "Open the elytra at the last second", boost on "Firework boost!", crash 0.12 s after "He experienced" starts.

## 4. Visual design
Sky gradient (day to space), clouds, cobblestone tower scrolling away, grass/dirt ground, stone wall, rotated stickman with textured wings, HUD (Y, hearts, chat line).

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, speed 1.05, voice spark (ElevenLabs) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 37_minecraft_comment-elytra --stills <times> --out /tmp/s
./make.sh 37_minecraft_comment-elytra
```

## 6. Problems & fixes
* Wings first pointed forward -> rotated to trail behind.
* Tower stayed on screen during the flight -> scrolls with the ground.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all effects below -13 dB under speech.
* Loudness: `work/checks/final_video.txt`; 21.64 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 5, 8.6, 9.6, 10.9, 11.6, 12.8, 15.5, 17.0, 17.6, 18.2, 19.8 s, and the contact sheet.
* Open: not listened to by a human.
