# WORKLOG - Fall challenge

## 1. Idea & hook
A "challenge" title and a stickman on a small pillar in the first second; the escalation 3 -> 10 -> 22 -> 23 blocks is the joke and the information. Punchline: the death at exactly 23 blocks, then the water bucket from 100 blocks without a scratch.

## 2. Facts & numbers
Java Edition fall damage = ceil(distance - 3) health points (2 points = 1 heart; 20 points total): `dmgOf(3) = 0`, `dmgOf(10) = 7`, `dmgOf(22) = 19` (1 point = half a heart left), `dmgOf(23) = 20` = dead (console.assert in scene.js). Water and slime blocks cancel fall damage (slime bounces unless sneaking), a hay bale reduces it by 80 %. The fall animation uses a sped-up gravity of 104 blocks/s^2 (real: about 20), e.g. 100 blocks take 1.39 s.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Landings are placed on the pauses of g2: 3 blocks inside the long pause after "Free.", 10 blocks exactly at the onset of "Ouch.", 22 blocks at the onset of "Half a heart!"; the 23-block death inside the pause after "Twenty-three blocks...". g4 gets a 1.28 s gap so that the silent 100-block fall ends right before "Zero damage!". Cards hang on "Water,", "hay," and "or slime."; the FOLLOW button on the last pause.

## 4. Visual design
Sky gradient that darkens with altitude, blocky clouds at fixed world heights, ruler with keyed numbers (3 / 10 / 22 / 23 / 100 in yellow), camera = ground line + block size computed from the current pillar height (zoom out while he rises), follow mode for the 100-block fall, hearts HUD (original sprites) with white flash and shaking at low health, death screen, 3 item cards.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub gpt_4o_mini_tts, voice cedar -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 19_minecraft_fall-challenge --stills <times> --out /tmp/s
./make.sh 19_minecraft_fall-challenge
```

## 6. Problems & fixes
* Pool beside the grass had a white gap -> water tiles are drawn on exactly the skipped grass tiles.
* The "-0" label of the 3-block drop stayed on screen during the next attempt -> labels last 1.1 s.
* The ruler continued above 100 blocks -> capped.
* Masking: fail horn and splash chime ran into the next line -> replaced by two short pops and a splash only.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest effect under speech is -10.8 dB (g2), the others -14 dB or lower.
* Loudness: `work/checks/final_video.txt`; 27.04 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.4, 1.5, 6.4, 7.2, 7.7, 8.2, 8.9, 10.0, 10.6, 11.2, 12.0, 12.6, 13.8, 14.5, 16.3, 18.0, 19.2, 19.9, 20.0, 20.8, 21.5, 22.0, 23.2, 24.0, 24.25, 24.5, 25.3 s, and the contact sheet.
* Open: not listened to by a human.
