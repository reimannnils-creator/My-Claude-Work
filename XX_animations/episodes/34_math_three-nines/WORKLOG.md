# WORKLOG - The biggest number with three nines

## 1. Idea & hook
Question in the first sentence, 999 as the obvious wrong answer.

## 2. Facts & numbers
99^9 = 913,517,247,483,640,899 (18 digits); 9^99 has 95 digits; 9^(9^9) has 369,693,100 digits (right-associative reading).

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
n1 regenerated (shorter); every event comes from the pauses (build_audio.py), so the rest follows unchanged.

## 4. Visual design
Black, yellow/green/red/blue; the 9^9 graphic and the "only nines" label were removed from the intro (nothing about powers before the ladder).

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2 (speed 0.97), voice river -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 34_math_three-nines --stills <times> --out /tmp/s
./make.sh 34_math_three-nines
```

## 6. Problems & fixes
* Removed the word "powers" from the voice line and the on-screen label per feedback.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all effects at or below -19 dB under speech.
* Loudness: `work/checks/final_video.txt`; 31.82 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 1, 2.5, 3.5, 4.5 s plus contact sheet, and the contact sheet.
* Open: not listened to by a human.
