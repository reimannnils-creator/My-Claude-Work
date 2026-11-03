# WORKLOG - Math! Collatz: 27 takes 111 steps (Math Bites #21)

## 1. Idea & hook
A tiny rule, a wild path, an open problem.

## 2. Facts & numbers
path of 27: 111 steps, maximum 9232 at step 77 (asserted); the conjecture has been checked up to about 2^68 (> 10^20) without a counterexample, no proof exists.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Rule lines on "even"/"odd", 27 on its line, chart climbs from "It climbs" to the peak at the end of "thirty-two", falls during "crashes down", ring on "reaches one".

## 4. Visual design
Black, yellow/green/red/blue; line chart (steps vs value, linear), counters step/n coloured by parity.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2 (speed 0.97), voice river -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 43_math_collatz-27 --stills <times> --out /tmp/s
./make.sh 43_math_collatz-27
```

## 6. Problems & fixes
* Counters overlapped captions -> chart moved up, counters left/right.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all effects below -17 dB under speech.
* Loudness: `work/checks/final_video.txt`; 21.46 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 1.5, 3.0, 4.8, 6.3, 9.0, 10.8, 13.5, 15.6, 18.2, 19.8 s, and the contact sheet.
* Open: not listened to by a human.
