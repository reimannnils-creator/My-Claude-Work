# 130_math_function-sounds - If Math Functions had a Sound (neon style, Math, no voice)

Six functions sonified: a dot travels along the curve while the pitch follows its height (pitch = 220 Hz x 2^(2.5 x height), height 0..1). sin x = sine, x^2 = triangle, floor(x) = six plucked notes of a major scale, 1/x, e^x and tan x = saw. An oscilloscope shows the current pitch (denser wave = higher pitch). All sound is synthesised with numpy (build_audio.py); the measured pitch matches the formula (e.g. sin at 2.1 s: 614 Hz expected, 614 Hz measured). 29 s.

Facts: Pitch mapping as above; e^x height = (e^x - 1)/(e^4 - 1); tan clipped to +-4.
Rebuild: `./make.sh 130_math_function-sounds`. Scheduled via Zernio: Sat 05.12. (see youtube/WEEK_LOG.md). Rendered with the upgraded encoder (crf 14, preset slow, tune animation, bt709).
Look: pipeline/neonkit.js. No voice: all sound is synthesised in build_audio.py.
