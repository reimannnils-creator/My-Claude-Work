# WORKLOG - Never hit villagers (comment short)

## 1. Idea & hook
Fulfils a viewer request (comment card on screen), same series as episode 39.

## 2. Facts & numbers
Village iron golems turn hostile when the player hits a villager; their attack throws the target upward. Golems offer poppies to villagers.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Jingle first (A.JINGLE_END), then six lines; events on the detected pauses.

## 4. Visual design
Villager (entity/villager/villager.png) and iron golem (entity/iron_golem/iron_golem.png) as 3D box models; oak house in the background.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice sunny (narrator) + honey (stickman) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 48_minecraft_comment-villager --stills <times> --out /tmp/s
./make.sh 48_minecraft_comment-villager
```

## 6. Problems & fixes
* First layout had the golem swing through the villager - new order: villager, stickman, golem.
* Comment text overflowed the card - size 38.
* The house shade box covered the sky - limited to the wall.
* Golem footsteps masked v3 - only between words now.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): under the limit after the footstep fix
* Loudness: `work/checks/final_video.txt`; 20.63 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 5.5, 8.3, 8.35, 8.6, 11.5, 13.0, 14.2, 14.4, 14.7, 15.3, 17.9, 18.5, 20.3, and the contact sheet.
* Open: not listened to by a human.
