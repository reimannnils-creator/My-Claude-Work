# WORKLOG - 136_math_birthday-paradox

Clean look v2 (`pipeline/cleankit.js`, no neon pink/blue; owner 05.12.): 365-day dot calendar, the common guess 183 (= 365/2) is crossed out, 23 gold dots (50.7 %) fly into a circle and all 253 pairs are drawn, 34 more people join (57 people = 1596 pairs, 99 %); HUD with people counter, chance counter and bar throughout. 30 s.

Facts: P(22) = 47.6 %, P(23) = 50.73 %, P(57) = 99.01 % (build_audio.py asserts). 23*22/2 = 253 pairs. Assumes 365 equally likely birthdays, no leap day.

Built 05.12.2026 (owner rule: do this day = produce the next day, Sun 06.12.). Frames checked on the contact sheet (work/stills); loudness -14 +-1 LUFS, true peak <= -1.5 dBFS (work/checks).

First version (05.12., neon pink/cyan, `neonkit.js`) was dropped the same evening after the owner's feedback and rebuilt in the clean look; the scheduled Zernio post got the new video via PUT /posts/<id> (same time slot).
