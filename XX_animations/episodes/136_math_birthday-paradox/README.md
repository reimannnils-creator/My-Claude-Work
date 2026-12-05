# 136_math_birthday-paradox - The birthday paradox: 23 people are enough

Clean look v2 (`pipeline/cleankit.js`, no neon pink/blue; owner 05.12.): 365-day dot calendar, the common guess 183 (= 365/2) is crossed out, 23 gold dots (50.7 %) fly into a circle and all 253 pairs are drawn, 34 more people join (57 people = 1596 pairs, 99 %); HUD with people counter, chance counter and bar throughout. 30 s.

Facts: P(22) = 47.6 %, P(23) = 50.73 %, P(57) = 99.01 % (build_audio.py asserts). 23*22/2 = 253 pairs. Assumes 365 equally likely birthdays, no leap day.
Rebuild: `./make.sh 136_math_birthday-paradox`. Scheduled via Zernio for Sun 06.12.2026 (see youtube/WEEK_LOG.md). Rendered with the encoder settings crf 14, preset slow, tune animation, bt709.
Voices (owner: no female narrator): storm (narrator, male) via Claude Hub ElevenLabs (eleven_multilingual_v2).
