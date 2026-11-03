# WORKLOG - Math! A rope around the Earth, one metre longer (Math Bites #22)

## 1. Idea & hook
Counter-intuitive result.

## 2. Facts & numbers
gap = 1/(2 pi) = 0.159155 m (asserted); equator 40 075 km, r = 6 378 137 m; basketball circumference 0.749 m (size 7) -> radius 0.119 m, so the rope ring is 2.3x the ball radius.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Formula lines in the second half of the r4 line, "same for every circle" at its pause, ball on "A basketball", Earth 1.5 s later.

## 4. Visual design
Planet with gradient, white rope ring, green arrows, mono formulas, basketball in yellow with black seams.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2 (speed 0.97), voice river -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 44_math_rope-around-earth --stills <times> --out /tmp/s
./make.sh 44_math_rope-around-earth
```

## 6. Problems & fixes
* "+1 m" label overlapped the planet -> planet moved up.
* Removed a distracting ring around "16 cm".

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all effects below -17 dB under speech.
* Loudness: `work/checks/final_video.txt`; 21.09 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 1.5, 3.8, 6.0, 7.8, 9.3, 12.4, 14.8, 16.8, 18.5, 19.5 s, and the contact sheet.
* Open: not listened to by a human.
