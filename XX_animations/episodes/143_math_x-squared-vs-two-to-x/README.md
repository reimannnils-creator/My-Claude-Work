# 143_math_x-squared-vs-two-to-x - x squared vs 2 to the x (Math Bites, clean look)

Clean look (cleankit.js): the two contenders x^2 (white) and 2^x (gold), then one row of two growing bars per step x = 1..5: 1 < 2, 4 = 4 (tie), 9 > 8, 16 = 16 (tie), 25 < 32; 2^x wins from x = 5 on, so the curves cross twice. 32 s.

Facts (checked in build_audio.py): x^2 = 2^x only at x = 2 and x = 4 (for x > 0, x^2 > 2^x only for 2 < x < 4); for every x >= 5, 2^x > x^2.
Rebuild: `./make.sh 143_math_x-squared-vs-two-to-x`. Scheduled via Zernio for Mon 07.12.2026 17:30 (see youtube/WEEK_LOG.md). Encoder crf 14, preset slow, tune animation, bt709.
Voice (owner: no female narrator): storm via Claude Hub ElevenLabs (eleven_multilingual_v2).
