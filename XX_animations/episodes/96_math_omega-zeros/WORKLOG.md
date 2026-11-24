# WORKLOG - Math Bites #40: 0.000...1 with ω zeros?

## 1. Idea & hook
Sequel to the channel's best math short; a comment question, a clear yes/no answer and a team question at the end.

## 2. Facts & numbers
A real decimal expansion is a sequence of digits indexed by the positive integers; ω (the first infinite ordinal) is not such an index. The sequence 10^-n tends to 0 (below any positive bound eventually, asserted in build_audio.py). In the hyperreal numbers there are positive infinitesimals ε < 1/n for all n.

## 3. Script & timing
Lines in `script.md`; every event time comes from the detected pauses of the voice lines (`build_audio.py` -> `timeline.json`). Effects on spoken lines are quiet (masking check in `work/logs/build_audio.log`, all <= -9 dB).

## 4. Visual design
Math Bites look, digit boxes in monospace at y 600 with green place numbers, shrinking blue bars, captions y 1190.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>
./make.sh 96_math_omega-zeros --stills 0.1,... --out <scratch>
./make.sh 96_math_omega-zeros
```
