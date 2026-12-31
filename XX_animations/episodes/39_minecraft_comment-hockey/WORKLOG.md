# WORKLOG - Comment short: hockey (@janetfish552)

## 1. Idea & hook
Creeper goalie gag.

## 2. Facts & numbers
Creeper model from the original entity texture (mc3d.js drawBoxes); puck/stick are drawn shapes.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Shot 0.42 s before "The puck hits", hiss on "hisses", boom on "Goal!".

## 4. Visual design
Arena with pixel crowd, oak boards, packed-ice floor, iron-bar goal, stickman with hockey stick, creeper swelling to 1.45x with white flashes, blast chips.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, speed 1.05, voice spark (ElevenLabs) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 39_minecraft_comment-hockey --stills <times> --out /tmp/s
./make.sh 39_minecraft_comment-hockey
```

## 6. Problems & fixes
* Creeper first drawn in profile (too thin) -> yaw -40.
* Goal cut off at the right edge -> moved left.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all effects below -13 dB under speech.
* Loudness: `work/checks/final_video.txt`; 20.34 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 6, 8.5, 11.5, 12.5, 13.2, 14.5, 15.4, 16.2, 18.5 s, and the contact sheet.
* Open: not listened to by a human.
