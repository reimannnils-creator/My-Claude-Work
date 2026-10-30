# WORKLOG - Never dig straight up!

## 1. Idea & hook
A two-line warning title in the first frame, then the stickman ignores it. The lava reveal on "Wait..." is the turn, the zoom-out the punchline.

## 2. Facts & numbers
Digging straight up in practice means pillaring (placing blocks under your feet), which is what the video shows; blocks can be placed onto lava, replacing flowing lava and source blocks alike - that is how he seals himself in (a simplification for the joke: the real lava would flow around the column). The lava lake is shown as a cutaway behind the stone, because a side-view cross-section cannot see through stone.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
a2: the four dig cycles are spread from the start of "Easy" to 0.3 s before "Wait..." (0.95 s each: swing, break, jump, place); the last block breaks just before "Wait...", the lake is revealed with it; lava runs down the shaft during the pause after "Wait..." and reaches his head on "is that lava?"; the three block placements are on the three shouts of a4; the zoom-out starts on "Okay." and ends after "completely stuck"; FOLLOW on the last pause.

## 4. Visual design
World drawn in block units (130 px, camera follows the pillar so his feet stay at y=1250, zoom 1 -> 0.42 at the end), stone back wall darkened, air cells black, cobblestone pillar, lava strips tinted dark with depth, orange glow once the shaft is open, two-line title at the top, bubbles above the head.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub gpt_4o_mini_tts, voice cedar -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 29_minecraft_dig-straight-up --stills <times> --out /tmp/s
./make.sh 29_minecraft_dig-straight-up
```

## 6. Problems & fixes
* The lava lake was visible from the first frame (it is high above, within the screen) and spoiled the reveal -> rows above the last block are drawn as stone until the block breaks, then the lake fades in.
* Masking: all effects well below -16 dB (dig hits are quiet).

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest effect under speech is -16.6 dB (a4), all others -19.7 dB or lower.
* Loudness: `work/checks/final_video.txt`; 21.54 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.6, 2.0, 3.4, 4.6, 5.5, 6.6, 6.9, 7.0, 7.3, 7.6, 7.9, 8.0, 8.7, 9.0, 9.6, 11.1, 12.1, 13.0, 14.0, 14.4, 15.5, 16.5, 17.5, 19.0, 20.5 s, and the contact sheet.
* Open: not listened to by a human.
