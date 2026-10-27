# WORKLOG - 10_math_hilberts-hotel

## 1. Idea & hook
First frame: yellow title "HILBERT'S HOTEL" and the row of doors (guests pop in within the first second). Aha: shifting everybody makes room in a full infinite hotel; n -> 2n makes room for infinitely many. Punchline: "inf + 1 = inf", "inf + inf = inf", FOLLOW.

## 2. Facts & numbers
All positions follow from room numbers: room x = 105 + 190(n-1); guest in room m jumps to RX(2m); new guest k drops into RX(2k-1); labels shown are room numbers computed in code (m, 2m, n, n+1). Check of the mappings:
```
python3 -c "print([n+1 for n in range(1,7)], [2*n for n in range(1,7)], [2*k-1 for k in range(1,7)])"
# [2, 3, 4, 5, 6, 7] [2, 4, 6, 8, 10, 12] [1, 3, 5, 7, 9, 11]
```

## 3. Script & timing
open 0.9 s, i1..i6, gaps 0.6 (last 1.3), total 34.36 s. Pauses (relative to line start): i1 [2.49-2.76]; i2 [1.06-1.34] [2.91-3.29]; i3 [1.22-1.67] [3.14-3.32]; i4 [1.10-1.36] [2.42-2.75]; i5 [1.99-2.48]; i6 [1.09-1.38].
Events (s): guests pop from 0.2; sign = i1 pause end + 1.2 = 4.86 ("full"); new guest enters 6.29, bumps 7.69 / 8.34 ("sorry", "no vacancy"); "THE TRICK" at i2 pause 1 end (9.48); slide wave starts 12.31 (i3 +0.5), one guest every 0.25 s, 0.8 s per slide; labels 1->2 at 13.71, 2->3 at 15.23 (i3 pause 1 end + 0.1), the rest and "n -> n+1" at 16.36 ("and so on"); i4: room 1 "free" + green sign at 18.73, new guest moves in 20.08, red sign + "a full hotel" 21.63, "a free room" 22.43; i5: blue queue 24.07, jumps start 26.50 (pause end + 0.1, 0.25 s apart, 1.1 s each), odd rooms free 28.52 ("odd rooms"), blue guests drop from 28.92; i6: infinity 30.65, lines 31.15 / 31.75, FOLLOW 31.98 (pause end).

## 4. Visual design
Title zone y=290 (HILBERT'S HOTEL -> THE TRICK -> n -> n+1 -> inf new guests -> n -> 2n), subtitle y=360. Guest lane y=470 with the sign (440x90, centre x=590). Room numbers y=585, doors 150x200 centred y=710, guests y=722 (r=34, yellow with room number; new guests blue with "+", light green once in room 1). Arrows under the row y=835-925, payoff words y=940 / 1030. Finale: infinity y=520, lines y=790 / 890, FOLLOW y=1010. Sign flips red -> green VACANCY (room 1 free) -> red. Labels hidden while a guest moves, so no number appears twice.

## 5. Build steps
```
cd /home/user/My-Claude-Work/XX_animations
./make.sh 10_math_hilberts-hotel --stills 0.3,1.5,4.0,5.6,7.4,9.0,10.3,12.5,13.6,14.6,16.5,19.5,20.5,21.3,22.3,24.5,26.0,27.2,28.4,29.5,31.6,33.0 --out /tmp/x/c
python3 pipeline/contact_sheet.py /tmp/x/c /tmp/x/c.png 6 330
./make.sh 10_math_hilberts-hotel     # final full build (after the label fix)
```

## 6. Problems & fixes
* At 13.6 s two guests showed the label "5" (guest 4 crossed the half-way point before guest 5 left) -> labels are blank while a guest moves (same for the doubling).
* At 16.5 s "THE TRICK" and "n -> n+1" cross-faded into an unreadable overlay -> "THE TRICK" now ends exactly when the next title starts.
* A guest at the hook: only the doors and title are visible at t=0.3 (guests pop in from 0.2 s on) - accepted, the title card is the hook.
* First masking check passed at once (worst -12.7 dB at the sign thud); sparkles/dings that follow a line are placed at `speech end + 0.1 s`.
* `--stills` re-runs the audio build; the final full build was last.

## 7. Final checks
Masking: i1 -12.7, i2 -17.6, i3 -24.5, i4 -24.4, i5 -29.9, i6 -17.5 dB (worst -12.7). Duration 34.37 s, 1080x1920, 30 fps. -14.4 LUFS, true peak -1.8 dBFS. Stills reviewed: 0.3, 1.5, 4.0, 5.6, 7.4, 9.0, 10.3, 12.5, 13.6, 14.6, 16.5, 19.5, 20.5, 21.3, 22.3, 24.5, 26.0, 27.2, 28.4, 29.5, 31.6, 33.0 s (before the label fix; the fix itself and the final contact sheet were not re-inspected frame by frame). Open points: only 6 rooms are visible, numbers are 34-50 px; the sixth door is cut off at the right edge by design.
