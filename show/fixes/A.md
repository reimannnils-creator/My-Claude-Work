# Fixes by builder A (shots 003-012, 098-100)

Every "before" file still works from `fixes/` (same `../lib` paths). The before/after stills are next to it
(`A-NNN-before.png`, `A-NNN-after.png`). Frames are local frames of the shot (0-based). The before files were
rebuilt from the final shot by reverting exactly the lines listed here (the originals were fixed in place right
after the review still showed the problem, the numbers quoted come from the review tools).

## 1. Shot 003, frame 239 (= the cut to 004): the word "Claude" jumps by about 1 px

- Before: the last frame of 003 and the first frame of 004 are meant to be identical (handoff inside scene 1).
  A pixel difference of the two stills (`ffmpeg blend=difference`) was not zero: YMAX 68 of 255 around the glyph
  edges of the grey word "Claude" under the little robot (the word sits 1 px lower in 003).
- Cause: in 003 the word is followed by the blinking caret, an `inline-block` with `height: 1em` and
  `vertical-align: -.12em` inside the same line box. It made the line box 34 px tall instead of 28.8 px and moved the
  text baseline, even while the caret was invisible (`opacity: 0`). 004 draws the word without a caret.
- Lines (shots/003.html, CSS):
  - before: `#word .cr { display: inline-block; width: .5em; height: 1em; margin-left: .06em; vertical-align: -.12em; background: currentColor; }`
  - after:  `#word .cr { display: inline-block; width: .5em; height: .95em; margin-left: .06em; vertical-align: top; background: currentColor; }`
- Check: difference 003 f239 / 004 f0: YMAX 68 -> 1.

## 2. Shot 005, frame 100: the eyes of the robot icon in the diagram are missing

- Before: the outline robot (left of "named after") has a visor but no eyes.
- Cause: the page's own CSS rule `svg * { fill: none; }` (so that outlines are not filled) beats the SVG
  presentation attribute `fill="#ff7a1a"` on the two eye rectangles: CSS always wins over presentation attributes.
- Lines (shots/005.html, SVG):
  - before: `<rect x="62" ... fill="#ff7a1a" id="p_e1"/>` and `<rect x="89" ... fill="#ff7a1a" id="p_e2"/>`
  - after:  `<rect x="62" ... style="fill:#ff7a1a" id="p_e1"/>` and `<rect x="89" ... style="fill:#ff7a1a" id="p_e2"/>`

## 3. Shot 007, frame 0 (= the cut from 006): the right half of the map is already filled in

- Before: 006 ends with six empty outlines. 007's first frame already showed the finished browser, terminal and
  editor screens (chat bubbles, `$ claude`, code lines): a visible jump at the cut. Only the left three devices are
  meant to fill in during 007, the right three in 008.
- Cause: the shared map markup shows every `.cnt` (screen content) by default. 006 hides all of them with
  `.dev .cnt { opacity: 0 }`; 007 animates only the children of the phone, tablet and laptop and had no rule for the
  other three wrappers.
- Lines (shots/007.html, CSS, after `#sync { opacity: 0; }`):
  - before: (nothing)
  - after:  `#c-browser, #c-terminal, #c-editor { opacity: 0; }`

## 4. Shots 007 and 008, frames 74-80 (007) and 46-50 (008): the robot's head leaves the picture

- Before: while he hops from the top edge of the tablet down to the laptop (007) and from the top edge of the browser
  down to the terminal (008) his antenna tip and head are above y = 0 (antenna tip at y = -21 in 007 f78, -8 in 008 f48).
  Found by scanning the robot's bounding box over all frames.
- Cause: `Shot.hops` measures the arc height `h` above the higher end of the hop. Both tops are only 200 px from the top
  of the picture, he is 150 px tall with antenna (more when stretched in the air) and `h` was 40 / 30.
- Lines:
  - shots/007.html, hop to the laptop: before `{ f: 72, ..., dur: 16, h: 40 }`, after `{ f: 72, ..., dur: 16, h: 6 }`
    (and the hop to the tablet `h: 24` -> `h: 12`, antenna tip at y = -1 in f51)
  - shots/008.html, hop to the terminal: before `{ f: 43, ..., dur: 15, h: 30 }`, after `{ f: 43, ..., dur: 15, h: 4 }`
- Files: `A-007b-before.html` (007), `A-008-before.html` (008).

## 5. Shot 012, frames 118-150: the robot stands on the border of the phone instead of in its screen

- Before: after he has hopped into the phone's screen the camera dives into the phone. He was eased towards a fixed
  point on the picture (960 / 700) while the phone itself drifts towards the middle of the picture at its own speed, so
  at frame 140 he straddles the phone's right border (half outside the screen he just entered).
- Cause: his target was a point of the picture, not a point of the phone.
- Lines (shots/012.html, inside `Clock.on`):
  - before:
    `const k = Ease.prog(f, DIVE0, 150, 'inOutCubic'); const wx = c.tx + IN[0] * c.S, wy = c.ty + IN[1] * c.S;`
    `const tx = wx + (960 - wx) * k, ty = wy + (700 - wy) * k;` then `--bx = tx - R2[0]`, `--by = ty - R2[1]`
  - after: `camAt` also returns `q` and the phone's screen centre `px, py`;
    `const dy = (IN[1] - P0[1]) * c.S * (1 - c.q) + 160 * c.q;` then `--bx = c.px - R2[0]`, `--by = c.py + dy - R2[1]`

## 6. Shot 099, frame 140: the robot flies through the line of code

- Before: on his way from the right half to the prompt the (translucent) robot crosses the end of the live line
  (`opacity:0.79;`, the last characters are covered by his body).
- Cause: a straight diagonal path with a size that only shrinks at the end of the move.
- Lines (shots/099.html):
  - before: `Shot.kf(b, '--size', [[0, 300], [112, 300], [176, 60, 'inOutCubic']]);` and
    `Shot.kf(b, '--by', [[0, 780], [112, 780], [176, 350, 'inOutCubic']]);`
  - after:  `Shot.kf(b, '--size', [[0, 300], [112, 300], [148, 96, 'inOutCubic'], [176, 60, 'inOutSine']]);` and
    `Shot.kf(b, '--by', [[0, 780], [112, 780], [146, 392, 'inOutCubic'], [176, 350, 'inOutSine']]);`
    (he shrinks first and goes up and over the line of code, then left to the prompt)

## Observation (not logged as a fix, could not be reproduced afterwards)

While building shot 008 the very first `__setFrame(0)` after load once returned the computed opacity of a CSS animation
(the blinking terminal caret, `animation: caretblink ... opacity`) although a `Shot.kf` on `opacity` of the same
element said 0; frames >= 5 were right and frame 0 was right afterwards. The rule from the shot guide ("one animation per
property per element") was broken there, so the caret now hides with `visibility` instead of `opacity`. Worth a look
if a shot ever shows a wrong first frame of an element that has a CSS animation.
