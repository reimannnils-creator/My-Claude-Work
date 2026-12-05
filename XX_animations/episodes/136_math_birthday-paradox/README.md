# 136_math_birthday-paradox - The birthday paradox: 23 people are enough

Neon Math Bites: probability curve P(n) = 1 - 365!/((365-n)! 365^n); the common guess 183 (= 365/2) is crossed out, the curve hits 50.7 % at n = 23, 23 people form 253 pairs (circle with all chords), 99 % at n = 57. 29 s.

Facts: P(22) = 47.6 %, P(23) = 50.73 %, P(57) = 99.01 % (build_audio.py asserts). 23*22/2 = 253 pairs. Assumes 365 equally likely birthdays, no leap day.
Rebuild: `./make.sh 136_math_birthday-paradox`. Scheduled via Zernio for Sun 06.12.2026 (see youtube/WEEK_LOG.md). Rendered with the encoder settings crf 14, preset slow, tune animation, bt709.
Voices (owner: no female narrator): storm (narrator, male) via Claude Hub ElevenLabs (eleven_multilingual_v2).
