# WORKLOG - Make him kill a zombie with a gun (comment short)

## 1. Idea & hook
Fulfils a viewer request, same series as episodes 39 and 48.

## 2. Facts & numbers
Minecraft Java has no firearms. Three bolts: the wiki lists 9 damage per crossbow bolt; zombie 20 HP with 2 armor (8 % less) gives 8.3 per bolt, so 3 hits (2 would leave 3.4 HP). The damage value was NOT re-verified in game - treat as to be confirmed.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Jingle first (A.JINGLE_END); shots at S1(g4)+0.1, +1.1 and S0(g5)+0.9 with reload animations between.

## 4. Visual design
Crossbow = original item textures (standby, pulling 0-2, loaded) rotated 135 degrees; bolt = arrow item; zombie = 3D box model (mc3d.js).

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice sunny (narrator) + honey (stickman) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 53_minecraft_comment-crossbow --stills <times> --out /tmp/s
./make.sh 53_minecraft_comment-crossbow
```

## 6. Problems & fixes
* Crossbow first rotated 45 degrees (tip pointed up) - now 135.
* The sprite was too small - 210 px.
* make failed: the jingle needs deepslate, cobblestone and torch in textures.list.
* pause layout of g5 was assumed 3, is 2 - assert added.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest -11.9 dB (the comment card pop)
* Loudness: `work/checks/final_video.txt`; 19.39 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 5.5, 8.5, 10.7, 11.1, 12.0, 13.3, 13.7, 14.6, 15.3, 16.0, 17.6, 19.0, and the contact sheet.
* Open: not listened to by a human.
