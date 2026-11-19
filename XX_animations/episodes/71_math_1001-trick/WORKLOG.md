# WORKLOG - Math Bites #36: the 1001 trick

## 1. Idea & hook
Retention data of 19.11.2026: math shorts over 30 s drop to 0.6-0.7 average views per viewer, short ones with an own action hold better. So: 21 s, the first sentence is the task for the viewer (pick a number), a number appears on screen at once, the reveal at 8 s, the explanation is one sentence. Ending question = the viewer's own number (123 / 777 / 999 as examples).

## 2. Facts & numbers
7 x 11 x 13 = 1001; abc abc = abc x 1000 + abc = abc x 1001; 472 x 1001 = 472472; 472472 / 7 = 67496; 67496 / 11 = 6136; 6136 / 13 = 472. Asserted in `build_audio.py` (also for all n = 100..999) and `console.assert` in `scene.js`; the numbers on screen are typed from these results.

## 3. Script & timing
Seven lines, pauses from `work/logs/build_audio.log`: digits are typed during "Four seven two.", the three divisions appear on "seven", "eleven", "thirteen", the explanation rows on the two sentences of m6.

## 4. Visual design
Math Bites look: black background, yellow / green / blue / red, brand tags, calculator panel (monospace), captions y 1165, question card y 1330, subscribe y 1590. The stickman (funStick) stands left of the panel, the equations are shifted right so he never covers a digit.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>      # voices generated with Claude Hub (river + honey)
./make.sh 71_math_1001-trick --stills 0.3,1.0,... --out <scratch>
./make.sh 71_math_1001-trick
```

## 6. Problems & fixes
* The stickman covered the first digits of the equations -> rows shifted right and smaller (70 px), bubble text 40 px.
* The "Four seven two." bubble covered the typed number -> smaller bubble.

## 7. Final checks
* Masking: `work/logs/build_audio.log`: loudest effect -20.2 dB under speech, no line flagged.
* Loudness: `work/checks/final_video.txt`; 21.53 s, 1080x1920, 30 fps, -14.6 LUFS integrated, LRA 2.5 LU, peak -1.8 dBFS.
* Stills reviewed: 0.3-20.6 s at every event, contact sheet.
* Open: not listened to by a human.
