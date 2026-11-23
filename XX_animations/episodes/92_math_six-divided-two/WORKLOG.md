# WORKLOG - Math Bites #38: 6 ÷ 2(1+2) = ? Solve it in 3 seconds

## 1. Idea & hook
Interactive + debate topic: the countdown makes viewers pause, the two camps make them comment.

## 2. Facts & numbers
Standard convention (÷ and × same precedence, evaluated left to right): 6 ÷ 2 × 3 = 9. Implied multiplication with higher precedence (used by some calculators, e.g. older Casio models): 6 ÷ (2·3) = 1. Asserted with exact fractions in build_audio.py and in scene.js.

## 3. Script & timing
Lines and lengths in `script.md`; every event time comes from the detected pauses of the voice lines (`build_audio.py` -> `timeline.json`), so picture and sound share one source. Effects on top of spoken lines are quiet (masking check in `work/logs/build_audio.log`, all lines <= -9 dB).

## 4. Visual design
Math Bites look (black, yellow/green/red/blue), expression in monospace 106 px at y 560, countdown ring y 900, captions y 1190, no stickman.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>      # voices generated with Claude Hub
./make.sh 92_math_six-divided-two --stills 0.1,... --out <scratch>     # preview frames, checked for overlaps
./make.sh 92_math_six-divided-two                                     # full build
```
