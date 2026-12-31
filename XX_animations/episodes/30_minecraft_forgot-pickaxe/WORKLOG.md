# WORKLOG - POV: you forgot your pickaxe at spawn

## 1. Idea & hook
The POV title is the first frame; the joke is the long punching sequence with an honest timer, followed by "+0". The format of the earlier Minecraft hits: one rule, one failure.

## 2. Facts & numbers
Without the right tool a block takes hardness x 5 seconds to break and does not drop its item: diamond ore (hardness 3.0) 15 s, stone (1.5) 7.5 s (console.assert in scene.js); diamond ore needs an iron pickaxe or better to drop a diamond (shown in the tooltip). The counter on screen runs 0.0 -> 15.0 s in about 7.8 s of video, i.e. a time-lapse.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
b1: he walks in and the ore glints after "Diamonds!"; b2: pockets, thought bubble after the pause; b3: he starts punching after "Fine."; b4: "Come on... | come on..." with a 1.2 s pause while the punching goes on, then 2.6 s of silent punching until the block breaks 0.15 s before b5; the "+0" after "It dropped..."; the SPAWN sign on b6; FOLLOW on the last pause.

## 4. Visual design
Tunnel with dark back wall, bright solid blocks (floor, ceiling, end wall) in 150 px blocks, flickering torch glow, a base zoom of 1.3 (plus a slow push-in while punching), vanilla-style tooltip and bitmap-font counter, bubbles above the head; the ore position is used to place counter and "+0".

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub gpt_4o_mini_tts, voice cedar -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 30_minecraft_forgot-pickaxe --stills <times> --out /tmp/s
./make.sh 30_minecraft_forgot-pickaxe
```

## 6. Problems & fixes
* His fist did not reach the ore -> he stands 240 px from the wall instead of 290 px.
* The tooltip covered the speech bubble and the SPAWN sign collided with the FOLLOW button -> tooltip at the top, sign and button moved.
* After the zoom the head position from the stickman call was in unzoomed coordinates -> bubbles use the transformed position.
* Loudness only -15.6 LUFS (quiet punches under the voice).

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest effect under speech is -13.0 dB (b3), all others -15.6 dB or lower.
* Loudness: `work/checks/final_video.txt`; 22.53 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.5, 1.0, 2.2, 3.6, 4.9, 6.5, 7.6, 8.0, 9.0, 10.0, 11.0, 13.0, 14.6, 15.2, 16.0, 17.0, 17.2, 18.6, 18.8, 20.6, 21.0 s, and the contact sheet.
* Open: not listened to by a human.
