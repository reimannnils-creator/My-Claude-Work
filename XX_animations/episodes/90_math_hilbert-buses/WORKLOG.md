# WORKLOG - Math Bites #37: Hilbert's Hotel Part 2: infinitely many buses

## 1. Idea & hook
Viewer question from the comments (WEEKPLAN Tag 1, community week). The re-upload of episode 10 on 22.11. got 55 views, so part 2 is a clearly new picture: comment card + buses instead of the single row of rooms, a 6x6 room grid and the prime colours.

## 2. Facts & numbers
Hotel guest in room n -> 2^n, bus k guest seat n -> p_(k+1)^n (3, 5, 7, 11, ...). By unique prime factorisation, p^a = q^b with primes p ≠ q and a, b ≥ 1 is impossible, so no two people share a room. Rooms 1..36 in the grid: occupied 2,4,8,16,32 (hotel), 3,9,27 (bus 1), 5,25 (bus 2), 7 (bus 3; 49 is off-grid), 11,13,17,19,23,29,31 (buses 4-10) = 18 rooms; empty 1, 6, 10, 12, 14, 15, 18, ... (every number with two different prime factors, and 1). Asserted with console.assert in `scene.js` (OWNER table built from the rule).

## 3. Script & timing
Lines and lengths in `script.md`; every event time comes from the detected pauses of the voice lines (`build_audio.py`, `timeline.json`), so picture and sound share one source. Effects that sit on a spoken line are quiet (masking check in `work/logs/build_audio.log`, all lines ≤ -9 dB).

## 4. Visual design
Math Bites look: black, yellow #FFD60A / green #7CFF6B / red #FF3B30 / blue #3EA6FF, brand tags y 96 / 146 (MATH BITES #37), header y 292, sub line y 366, grid 6x6 (pitch 150 x 110, tiles 136 x 98) from y 480 to 1030, captions y 1190 size 64. No stickman. Music: music_math (bpm 60, seed 90) at RMS 0.02; masking check all lines ≤ -10 dB.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>      # voices generated with Claude Hub
./make.sh 90_math_hilbert-buses --stills 0,3.6,... --out <scratch>   # preview frames
./make.sh 90_math_hilbert-buses                                     # full build
```
Checks: stills + `work/stills/contact_sheet.png` looked through (no overlaps of caption / panels / bubbles), loudness -14.4 LUFS, true peak -1.8 dBFS.
