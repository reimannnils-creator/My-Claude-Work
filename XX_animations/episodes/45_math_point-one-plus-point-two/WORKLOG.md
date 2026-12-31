# WORKLOG - Math! 0.1 + 0.2 is not 0.3 (Math Bites #23)

## 1. Idea & hook
A famous bug everyone can try at home.

## 2. Facts & numbers
0.1 + 0.2 = 0.30000000000000004 in IEEE double (asserted in scene.js); bits of 1/10 by exact doubling; exact decimal values via BigInt: 0.1 = 0.1000000000000000055511..., 0.2 = 0.2000000000000000111022..., sum = 0.3000000000000000444089..., 0.3 = 0.2999999999999999888977...

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
0.1 on "zero point one", +0.2 after the pause, 4 on "a four", bits during the first b3 sentence, comparison rows over b4, code on the last line.

## 4. Visual design
Black, mono text, bits in groups of 4, repeating 1001 highlighted blue, differing digits in colour.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2 (speed 0.97), voice river -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 45_math_point-one-plus-point-two --stills <times> --out /tmp/s
./make.sh 45_math_point-one-plus-point-two
```

## 6. Problems & fixes
* The red 4 was one character too far left -> index fixed.
* Header too wide -> "WHAT IT STORES".

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all effects below -17 dB under speech.
* Loudness: `work/checks/final_video.txt`; 23.83 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 1.2, 2.9, 4.2, 6.2, 7.6, 8.6, 10.5, 12.3, 14.0, 16.5, 18.2, 20.5, 21.8 s, and the contact sheet.
* Open: not listened to by a human.
