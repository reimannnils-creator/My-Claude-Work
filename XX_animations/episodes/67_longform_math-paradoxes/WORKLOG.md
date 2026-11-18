# WORKLOG - 10 math paradoxes that melt your brain

## 1. Idea & hook
Idea 2 of `LONGFORM_IDEAS.md`. Hook: "Ten math puzzles. Every one has an answer that feels completely wrong, and every one is true." The video is built like a game: question -> 3-2-1 guess countdown -> answer -> the Stick's reaction; BRAIN MELT meter in the HUD (10 % per paradox, the brain icon melts), halftime card after five paradoxes (comment your score), final question "which paradox melted your brain the most? write its number".

## 2. Facts & numbers
Asserted in `build_audio.py`: pizza areas (pi*9^2 = 254.47, 2*pi*6^2 = 226.19, +12.5 %; 6-inch -> 12-inch = x4), watermelon (99 kg water + 1 kg dry; 1 kg = 2 % -> 50 kg), pigeonhole (colors + 1), Monty Hall run of 1,000 games with a fixed seed (seed 1: stay 332, switch 668; asserted 300..366), birthday (P(23) = 0.5073, P(22) < 0.5, P(70) > 0.999, 253 pairs), rope (1 m / 2 pi = 15.9 cm), chessboard (2^63 = 9,223,372,036,854,775,808, 2^64 - 1 = 18,446,744,073,709,551,615, square 32 = 2,147,483,648), manhole (sqrt(2) = 1.414). "Hundreds of years of the world's rice harvest" was checked with a rough estimate (about 0.02-0.025 g per grain, about 520 million tonnes a year -> 700-900 years).

## 3. Script & timing
58 voice chunks, 1,066 words (49 first, 9 added for extra explanations and the halftime moment), voices `river` (narrator, speed 0.97) and `honey` (Stick). Silent beats: chapter cards 2.0 s, guess countdowns 3.2 s (paradox 10: 2.8 s), end screen 18 s. `longlib.items()` times every sentence inside a voice chunk, so formulas, counters and chart points appear when they are spoken. Total 435.87 s.

## 4. Visual design
Landscape engine (1920x1080), per-chapter accent colour and background tint, headline that changes with the narration, photo cut-outs with glow, Monty Hall doors with goat/car drawn on the canvas, 1,000-game simulation grids, 23-people pair graph and probability curve, number-line style 0.999... proof, planet and basketball with the same 15.9 cm gap, Hilbert's hotel with sliding guests, chessboard with doubling heat map, side-view lid that tilts and falls into the hole; the Stick falls through the lid at the end ("I am in the hole!"). Captions at y 968; the Stick stays at x 1745 so the stage (x 70..1600) is free.

## 5. Build steps
```
cd XX_animations
python3 pipeline/pack_photos.py episodes/67_longform_math-paradoxes pizza=assets_custom/cut/pizza.png:640 watermelon=... sock_red=... sock_blue=... manhole_round=... manhole_square=...
python3 pipeline/voice_batch.py episodes/67_longform_math-paradoxes      # voices generated with Claude Hub eleven_multilingual_v2 (river + honey)
node pipeline/render.js episodes/67_longform_math-paradoxes --stills 20,60,120 --out /tmp/s
./make.sh 67_longform_math-paradoxes
```

## 6. Problems & fixes
* Layout fixed on stills: intro title overlapped by the "10", "AREA x4" label touching the pizza, BEST DEAL badge wider than its text, melon label under "BEFORE", "IT IS DARK" under the countdown ring, "NO MATCH" over the slots, tiny pigeons in the holes, "SWITCH?" label under the headline (doors moved down), the goat looked like an ant (redrawn), the 0.999... row did not scale correctly (positions interpolated instead of scaled), the "1" of the zero stream was hidden behind the zeros (real mono advance measured), outro tiles under the bubble (tiles smaller, Stick lower), end-screen Stick hidden under the dim layer (drawn above it).
* Found on the final video and fixed with a second render: the chessboard counter showed "SQUARE 56" above "SQUARE 64 = ?" for about 0.5 s (the label is now hidden while the question is shown) and the halftime question was partly hidden by the Stick's bubble (halftime texts moved left).
* Voice lines p1e, p9d, p10c have exactly the same file size (2.09 s each); the texts differ (credit counts and checksums differ) - plausible quantisation of the MP3 frames.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest -9.9 dB (p9b), no line flagged.
* Loudness: `work/checks/final_video.txt`; 435.87 s, 1920x1080, 30 fps, -14.7 LUFS integrated, LRA 6.5 LU, peak -1.5 dBFS.
* Stills reviewed: intro, every chapter at 8-16 times, halftime, outro, end screen, thumbnail, 12 evenly spaced frames + contact sheet.
* Open: not listened to by a human. Published on YouTube via Zernio on 18.11.2026 18:29 (Europe/Berlin): https://www.youtube.com/watch?v=TkF9JR7Re_M
