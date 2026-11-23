# WORKLOG - Math Bites #39: You asked: 9 pentated to 9

## 1. Idea & hook
Viewer question + the channel's big-number series (three nines, tetration).

## 2. Facts & numbers
Knuth's up-arrows: a↑↑↑2 = a↑↑a, a↑↑↑(n+1) = a↑↑(a↑↑↑n). So 9↑↑↑2 = 9↑↑9, 9↑↑↑3 = 9↑↑(9↑↑9), 9↑↑↑9 = 9↑↑(9↑↑(...(9↑↑9)...)) with nine 9s / eight ↑↑ (asserted in build_audio.py and scene.js). Graham's sequence: g₁ = 3↑↑↑↑3, g(n+1) = 3 ↑^(g(n)) 3, Graham's number = g₆₄.

## 3. Script & timing
Lines and lengths in `script.md`; every event time comes from the detected pauses of the voice lines (`build_audio.py` -> `timeline.json`), so picture and sound share one source. Effects on top of spoken lines are quiet (masking check in `work/logs/build_audio.log`, all lines <= -9 dB).

## 4. Visual design
Math Bites look, header y 292, towers in monospace, braces with labels, captions y 1190.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>      # voices generated with Claude Hub
./make.sh 94_math_pentation --stills 0.1,... --out <scratch>     # preview frames, checked for overlaps
./make.sh 94_math_pentation                                     # full build
```
