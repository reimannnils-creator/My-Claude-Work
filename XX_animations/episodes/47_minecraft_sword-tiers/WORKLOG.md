# WORKLOG - Sword tiers: hits to kill a zombie

## 1. Idea & hook
Simple ranking question with a surprise (wood: 6 hits, not 5) - same format as the pickaxe tiers short that did well.

## 2. Facts & numbers
Java Edition, fully charged hits, no crits. Damage: wood 4, gold 4, stone 5, iron 6, diamond 7, netherite 8. Zombie: 20 HP, 2 armor, toughness 0 -> dealt = d * (1 - max(0.4, 2 - d/2)/25): 3.936 / 3.936 / 4.92 / 5.904 / 6.888 / 7.872 -> hits 6 / 6 / 5 / 4 / 3 / 3 (asserted in build_audio.py and scene.js). Five wooden hits = 19.68, 0.32 HP left. Copper sword (1.21.9+) left out on purpose (would be 5 hits, like stone).

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Board rows appear when the sword is named, the number when it is said; fights run at a fixed tempo (0.2 s per hit) and start no earlier than the row.

## 4. Visual design
Day sky, grass; board with item textures and hit pips that fill with the real hits below; zombie = original entity texture as 3D boxes (mc3d.js) with red hurt flash and puff on death.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice sunny (narrator) + honey (stickman) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 47_minecraft_sword-tiers --stills <times> --out /tmp/s
./make.sh 47_minecraft_sword-tiers
```

## 6. Problems & fixes
* Bubble overlapped the board - moved down.
* "0.3 HP LEFT" collided with the Java note - note moved into the panel.
* Hurt tint was too strong - only 0.14 s per hit now.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest -12.5 dB
* Loudness: `work/checks/final_video.txt`; 22.14 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 1.5, 4.2, 6.0, 6.9, 7.2, 8.6, 10.75, 11.3 ... 21.0, and the contact sheet.
* Open: not listened to by a human.
