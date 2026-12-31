# WORKLOG - Math! Four cuts, eleven pizza pieces

## 1. Idea & hook
Everyone guesses 8.

## 2. Facts & numbers
All four chords cross each other inside the circle (checked in scene.js), no three meet: pieces = 1 + n + C(n,2).

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Pause layout asserted in build_audio.py; cuts at the spoken numbers.

## 4. Visual design
Math Bites style; chord angles found by search so the crossings are well separated.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river (speed 0.97) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 56_math_pizza-cuts --stills <times> --out /tmp/s
./make.sh 56_math_pizza-cuts
```

## 6. Problems & fixes
* First chords gave three nearly identical crossings - replaced by a spread-out set.
* The table touched the 7+4=11 line - moved.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all under -14 dB
* Loudness: `work/checks/final_video.txt`; 23.34 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 1.5, 5.0, 6.8, 8.8, 10.2, 12.5, 14.2, 16.0, 17.0, 20.0, 22.0, and the contact sheet.
* Open: not listened to by a human.
