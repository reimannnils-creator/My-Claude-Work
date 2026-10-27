# WORKLOG - 08_math_gauss-5050

## 1. Idea & hook
First frame: "1 + 2 + 3 + ... + 100 = ?". Aha: pair the ends, every pair is 101, 50 pairs. Punchline: "50 x 101 = 5050" in large light green, then the general formula with a dot picture, FOLLOW.

## 2. Facts & numbers
```
python3 -c "print(sum(range(1,101)), 50*101, sum(range(1,11)), 10*11//2)"   # 5050 5050 55 55
```
`scene.js` recomputes: TOTAL by loop, PAIRS = 100/2, PAIR_SUM = 101, throws if TOTAL != PAIRS*PAIR_SUM; `tri(n)` loop for 10 (55) and 100 (5050). Staircase dots counted by construction: 55 yellow + 55 blue = 110 = 10 x 11. "Gauss at nine" is the traditional story, voiced as "the story goes".

## 3. Script & timing
open 0.9 s, h1..h5, gaps 0.6 (last 1.3), total 28.05 s. Pauses (relative to line start): h1 [1.88-2.14]; h2 [3.09-3.48] [4.69-4.80]; h3 [1.12-1.34] [2.10-2.43] [3.28-3.47]; h4 [0.84-1.07] [2.36-2.81]; h5 [0.57-0.67] [2.77-3.08].
Events: FAST at h1 pause end (3.04 s); row at h2+0.2; arc 1 at h2 pause 0 end (7.81 s, "One plus one hundred"), label 101 at h2 pause 1 end + 0.35 (9.48 s); arc 2 at h3+0.15, label at pause 0 end + 0.2; arc 3 at pause 1 end, label at pause 2 end + 0.2; fill of the 47 remaining arcs at h4+0.1 (0.8 s); arcs turn green at "each worth" (h4 pause 0 end); "50" / "x 101" / "= 5050" at h4 pause 1 end + 0 / 0.75 / 1.65 (proportional inside "Fifty times one hundred one is five thousand fifty"); h5: staircase at +0.05, rotated copy at pause 0 end (23.43 s), formula +0.9, "/ 2 = 55" +1.7, "n = 100" at pause 1 start + 0.1, FOLLOW at pause 1 end (25.84 s).

## 4. Visual design
Row at y=700 (boxes 120x96, pitch 145), arcs ellipses above (heights 270 / 190 / 110, labels 101 stacked at x=540 between the arcs), 47 thin nested arcs in the middle (1.6 px, they form a fan), per-pair equations y=830-954, counter y=800, big equation y=930. Title starts large (y=600) and shrinks to y=285. Scene B: dot grid pitch 48, x 300-780, y 490-922, frame dashed green, formula y=290, "n = 100" y=372, count line y=990, FOLLOW y=1085. Colours: pairs green, tokens blue, staircase yellow, copy blue, FAST red. Captions y=1190.

## 5. Build steps
```
cd /home/user/My-Claude-Work/XX_animations
./make.sh 08_math_gauss-5050 --stills 0.5,2,4.3,6.5,8.3,10,12,13.5,15.4,17.3,19.2,20.5,22.4,23.6,24.8,25.6,26.8 --out /tmp/x/b
python3 pipeline/contact_sheet.py /tmp/x/b /tmp/x/b.png 6 330
./make.sh 08_math_gauss-5050 --stills 17.8,20 --out /tmp/x/b2
./make.sh 08_math_gauss-5050        # final full build (last run)
```

## 6. Problems & fixes
* Masking: ding after "five thousand fifty" overlapped the end of the line (-4.6 dB, flagged) -> ding at `speech end + 0.1 s` (-18.2 dB).
* The 47 nested arcs (3 px, glow) merged into a solid blue half disc -> 1.6 px, almost no glow, now a visible fan; they turn green with the "each worth 101" words.
* Leftover dead lines in the hook code (FAST/fade) and a messy "= ?" scaling -> replaced by a fixed-size "= ?" that fades while the title moves.
* Frame rectangle of the staircase had a wrong width formula -> `strokeRect(GX-30, GY-30, NS*PITCH+60, (NS-1)*PITCH+60)`.
* `--stills` re-runs the audio build; the full build was run last so the manifest matches.

## 7. Final checks
Masking: h1 -26.8, h2 -17.6, h3 -12.1, h4 -18.2, h5 -14.8 dB (worst -12.1). Duration 28.07 s, 1080x1920, 30 fps. -14.4 LUFS, true peak -1.7 dBFS. Stills reviewed: 0.5, 2, 4.3, 6.5, 8.3, 10, 12, 13.5, 15.4, 17.3, 17.8, 19.2, 20, 20.5, 22.4, 23.6, 24.8, 25.6, 26.8 s and the 12-frame contact sheet. Open points: small text (lines "1 + 100 = 101" at 46 px, labels 36 px); the equation "50 x 101 = 5050" is centred on its final width so it starts left of centre while building; the thin fan of nested arcs shows a moire in places.
