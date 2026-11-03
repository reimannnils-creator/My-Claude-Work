# WORKLOG - Why can't I sleep?! (monsters nearby)

## 1. Idea & hook
Everyone who plays knows the message.

## 2. Facts & numbers
The refusal message in the game is "You may not rest now, there are monsters nearby". Zombie = original entity texture as a 3D box model (mc3d.js).

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Lying down 0.7 s before the end of the first line, message right after it; he walks on "It's just one zombie", punches 0.25 s into "One punch.", walks back during "Okay.", second zombie before "finally sleep".

## 4. Visual design
Scale 1.08, night sky with stars and moon, planks house, dirt/grass ground, bubbles for his lines, two-line action bar message.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub gpt_4o_mini_tts (with delivery instructions), voice cedar -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 40_minecraft_cant-sleep --stills <times> --out /tmp/s
./make.sh 40_minecraft_cant-sleep
```

## 6. Problems & fixes
* Message did not fit the width -> two lines.
* Scene too small/offset -> camera scale 1.08, shifted world left.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all effects below -12 dB under speech.
* Loudness: `work/checks/final_video.txt`; 16.44 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.7, 2.1, 3.4, 4.8, 6.2, 7.5, 8.9, 10.3, 11.7, 13.0, 14.4, 15.8 s, and the contact sheet.
* Open: not listened to by a human.
