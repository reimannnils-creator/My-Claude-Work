# WORKLOG - Math! You were right: 9 tetrated to 9

## 1. Idea & hook
Directly answers viewers (comment cards) - comments drive the algorithm.

## 2. Facts & numbers
9^9 = 387 420 489 (BigInt); 9^(9^9) has floor(387420489 * log10 9) + 1 = 369 693 100 digits (asserted in scene.js).

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Six lines, events on detected pauses.

## 4. Visual design
Math Bites style, black background, comment cards like YouTube.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river (speed 0.97) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 49_math_tetration --stills <times> --out /tmp/s
./make.sh 49_math_tetration
```

## 6. Problems & fixes
* Third comment overflowed the card - smaller font for long text.
* Tower in scene E ran into the captions - redesigned as a vertical stack with a brace.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all lines under the limit
* Loudness: `work/checks/final_video.txt`; 37.48 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: all scenes, and the contact sheet.
* Open: not listened to by a human.
