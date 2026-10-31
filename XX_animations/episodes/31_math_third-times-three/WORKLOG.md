# WORKLOG - Math! 1/3 + 1/3 + 1/3 = 0.9999?

## 1. Idea & hook
v1 had no red thread: viewers did not know what the video was about. Now the opening line asks the question and the question stays visible all the time.

## 2. Facts & numbers
Long division 1 / 3: every step 10 = 3 x 3 + 1, remainder always 1. 0.33..3 (n digits) x 3 = 0.99..9 and 1 - 0.99..9 = 10^-n (exact BigInt check in scene.js). No finite copy equals 1, the endless one has no gap, so the difference is 0.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
New 7-line script (t1-t7). Events are taken from the detected pauses of each line (build_audio.py): question on t1, pies after "Let's see.", 1/3 = 0.333... on "zero point three three three", columns on "So three of them make", division on "Divide one by three", truncated copies from the start of t5 with the red gaps on "tenth / hundredth / thousandth", "no gap left" on its sentence, answer on "is exactly one".

## 4. Visual design
Black background, yellow/green/red/blue only; persistent headline "0.999... = 1 ?" (mono) at y=235, scene header at y=345, captions at the bottom.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2 (speed 0.97), voice river -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 31_math_third-times-three --stills <times> --out /tmp/s
./make.sh 31_math_third-times-three
```

## 6. Problems & fixes
* v1 lacked a red thread -> new narration, persistent question, new scene headers.
* Division rows sped up (0.3 s) so they finish inside the line.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all effects at or below -18.8 dB under speech.
* Loudness: `work/checks/final_video.txt`; 36.65 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 1.5, 6, 7.3, 10.3, 13, 14.9, 17.2, 19.5, 23, 24.5, 26.2, 28, 29.5, 31, 32.6, 34.5 s, and the contact sheet.
* Open: not listened to by a human.
