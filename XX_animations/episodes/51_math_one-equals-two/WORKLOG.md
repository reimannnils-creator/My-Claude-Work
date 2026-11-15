# WORKLOG - Math! 1 = 2? Find the mistake

## 1. Idea & hook
Comment bait: viewers love to point out the mistake.

## 2. Facts & numbers
All steps before the division hold for a = b (asserted in scene.js); dividing by a - b = 0 is undefined.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Events on detected pauses; pause layout asserted in build_audio.py.

## 4. Visual design
Math Bites style.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river (speed 0.97) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 51_math_one-equals-two --stills <times> --out /tmp/s
./make.sh 51_math_one-equals-two
```

## 6. Problems & fixes
none so far

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all under the limit
* Loudness: `work/checks/final_video.txt`; 26.20 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 2.5, 9.5, 13.5, 17.3, 19.0, 20.5, 22.5, 25.5, and the contact sheet.
* Open: not listened to by a human.
