# Fixes by builder C (shots 023-029 scene 4 "The model menu", 053-057 scene 7 "Thinking and changing your mind")

All "before" files are the finished shot with ONLY that one defect put back (they play from `fixes/`, same `../lib` paths;
`C-023-before.html` and `C-024-before.html` are the real first versions of those two lines of work, the others were rebuilt from the
finished shot by putting the listed lines back). PNGs are 1920x1080 stills made like `tools/stills.js` (`?rec`, `__setFrame(f)`).
Pixel counts are "pixels that differ by more than 24/255" between two still frames, measured with ffmpeg `blend=difference`.
Two entries (C-023, C-024) are determinism bugs: their PNGs are amplified (x40) differences between "played through frame by frame"
and "opened directly at ?f=N", cropped and enlarged (the "before" image shows the pixels that differ, the "after" image is black).

---

## C-054 — the thought bubble is invisible: 053's last frame is not 054's first frame

- **Shot / frame:** 054, local frame 0 (and every frame of the shot). `fixes/C-054-before.html`, `C-054-before.png`, `C-054-after.png`.
- **What was wrong:** 054 starts on 053's last frame: a cloud with a tail above the robot. In the before still the bubble is gone: only the three
  trail circles are left next to the card; the live line `scale:1.4;` would have scaled nothing (the number moved, the picture did not). 8890 pixels
  differ from 053 f199 before, 716 after (the rest is the idle antenna sway).
- **Cause:** the bubble markup was copied from 053, where the cloud and the three tail circles start invisible (`opacity="0"` attributes) and are popped
  in by `Shot.kf` animations that only exist in 053. 054 has no such animations, so the attributes stayed and everything was drawn with opacity 0.
- **Lines changed (shots/054.html, the bubble `<svg>`):**
  before
  ```html
  <circle class="t" id="tl3" cx="0" cy="-10" r="6" opacity="0"/>  (same for tl2, tl1)
  <g id="cloud" opacity="0">
  ```
  after
  ```html
  <circle class="t" id="tl3" cx="0" cy="-10" r="6"/>  (same for tl2, tl1)
  <g id="cloud">
  ```

## C-053 — the Thinking card never leaves the menu ("Invalid keyframe value" warnings)

- **Shot / frame:** 053, local frame 100 (the card should sit at the right of the menu by frame 80). `fixes/C-053-before.html`, `C-053-before.png`, `C-053-after.png`.
- **What was wrong:** at frame 100 the Thinking row is still inside the menu panel (lit, glowing) and the panel never closes up behind it; the shot's
  whole idea ("the row slides out of the group") did not happen. The console printed `Invalid keyframe value for property left: 160` (and for `top`,
  `width`, `height`). 11101 pixels differ between the before and the after still.
- **Cause:** `Shot.kf` passes the numbers straight to the Web Animation. Registered custom properties (`--x`) take unitless numbers, but the layout properties
  `left`, `top`, `width`, `height` need a unit: a bare `160` is an invalid keyframe value and the whole animation is dropped (no error, only a warning).
- **Lines changed (shots/053.html, script):**
  before
  ```js
  Shot.kf('#card', 'left', [[0, 160], [48, 160], [80, 820, 'inOutCubic']]);
  Shot.kf('#card', 'top', [[0, 552], [48, 552], [80, 310, 'outCubic']]);
  Shot.kf('#card', 'width', [[0, 560], [48, 560], [80, 420, 'inOutCubic']]);
  Shot.kf('#menu', 'height', [[0, 232], [52, 232], [78, 156, 'inOutCubic']]);
  ```
  after
  ```js
  Shot.kf('#card', 'left', [[0, '160px'], [48, '160px'], [80, '820px', 'inOutCubic']]);
  Shot.kf('#card', 'top', [[0, '552px'], [48, '552px'], [80, '310px', 'outCubic']]);
  Shot.kf('#card', 'width', [[0, '560px'], [48, '560px'], [80, '420px', 'inOutCubic']]);
  Shot.kf('#menu', 'height', [[0, '232px'], [52, '232px'], [78, '156px', 'inOutCubic']]);
  ```

## C-057 — the chips are grey on the first frame (056 ends with orange chips)

- **Shot / frame:** 057, local frame 0. `fixes/C-057-before.html`, `C-057-before.png`, `C-057-after.png`.
- **What was wrong:** 056's last frame has two orange chips ("Opus 5.5", "Extra high"); 057 shows them grey/white for the first frame and then fades the
  whole conversation out, a visible colour jump at the cut. 2971 pixels differ from 056 f299 before, 170 after (antenna sway).
- **Cause:** in 056 the chip colours are animated (Web Animations). 057 repeats the end state as plain CSS (`.c { border-color:#ff7a1a; color:#ff7a1a }`), but
  `lib/ui.css` has `.chip.fg { color: var(--fg); border-color: var(--edge) }` (specificity 0,2,0) which beats the single class `.c` (0,1,0).
- **Lines changed (shots/057.html, CSS), added:**
  ```css
  #c1, #c2 { border-color: #ff7a1a; color: #ff7a1a; }
  #c3 { border-color: #2a2a28; color: #d8d8d0; }
  ```

## C-026 — frame 0 is not 025's last frame (an orange line in the menu and a file name over the chat)

- **Shot / frame:** 026, local frame 0 (until the label should appear at 16). `fixes/C-026-before.html`, `C-026-before.png`, `C-026-after.png`.
- **What was wrong:** 026 must start on 025's last frame. In the before still the border under the "Model" row is orange and the live-code file label
  `shots/026.html` already floats over the chat window. 3577 pixels differ from 025 f199 before, 651 after (the robot's antenna phase and edge antialiasing).
- **Cause:** (1) the row was made "lit" with the class `.lit`; `lib/ui.css` defines `.lit { border-color: var(--acc) !important; box-shadow: ... }`, so the
  row's bottom border turned orange, which 025's version of the same row (colour and background animated, no class) does not have. (2) The label `#file`
  is a plain element that is visible from frame 0; shot 031 shows its label from the start, here it has to wait for the chat to leave.
- **Lines changed (shots/026.html):**
  before
  ```html
  <div class="row lit" id="r1" style="top:0">Model<div class="chip fg chipx">Sonnet 5.5</div></div>
  ```
  after
  ```html
  <div class="row" id="r1" style="top:0">Model<div class="chip fg chipx">Sonnet 5.5</div></div>
  ```
  ```css
  #r1 { color: #ff7a1a; background: rgba(255,122,26,.09); }
  ```
  ```js
  Shot.kf('#file', 'opacity', [[0, 0], [16, 0], [26, 1, 'outCubic'], [262, 1], [290, 0, 'inOutSine']]);
  ```

## C-027 — the caption words never slide in (only fade)

- **Shot / frame:** 027, local frame 104 (the word "Claude" arrives at 100 with an 8 px slide up). `fixes/C-027-before.html`, `C-027-before.png`, `C-027-after.png`.
- **What was wrong:** in the before still "Claude" sits at its final height while it is still fading in; in the after still it is 3 px lower, as the
  `translate` keyframes ask. The same holds for every word of the caption (`#l1`-`#l4`, `#r1`).
- **Cause:** the words are `<span>`s inside the caption line. A non-replaced inline box is not a transformable element, so `translate` (and `scale`) on it
  is ignored; `opacity` works, so nothing looked broken. (theme.css additionally forces `.stage span { position: relative }`.)
- **Line changed (shots/027.html, CSS; 028 uses the same rule from the start):**
  before `.cap .w { opacity: 0; }`  after `.cap .w { opacity: 0; display: inline-block; }`

## C-024b — the effort dots are vertical lines and the Model chip sits on the word "Model"

- **Shot / frame:** 024 (025, 053 and 054 reuse the fixed menu markup), local frame 120. `fixes/C-024b-before.html`, `C-024b-before.png`, `C-024b-after.png`.
- **What was wrong:** the five-dot effort slider is drawn as five thin vertical bars and the model chip overlaps the label "Model" instead of sitting at the
  right edge of the row.
- **Cause:** `theme.css` has `.stage span, .stage b, .stage i, .stage em { position: relative }` (inline helpers). The dots were `<i>` and the chip a `<span>`:
  they stay inline, so `width/height` are ignored (the dot becomes a line of its border) and `right: 28px` shifts a relatively positioned box
  instead of pinning it to the row's right edge.
- **Lines changed (shots/024.html):**
  before
  ```html
  <span class="chip fg chipx">Sonnet 5.5</span>
  <i class="trk"></i><i id="d1" style="left:0"></i> ... <i id="d5" style="left:142px"></i>
  ```
  ```css
  .row .chipx { right: 28px; top: 16px; }
  .dots i { top: 27px; width: 18px; height: 18px; ... }
  ```
  after
  ```html
  <div class="chip fg chipx">Sonnet 5.5</div>
  <div class="d trk"></div><div class="d" id="d1" style="left:0"></div> ... <div class="d" id="d5" style="left:142px"></div>
  ```
  ```css
  .row .chipx { right: 28px; top: 16px; position: absolute; }
  .dots .d { top: 27px; width: 18px; height: 18px; ... }
  ```

## C-024 — the folding menu is not the same frame when played through and when opened directly (determinism)

- **Shot / frame:** 024, local frames 216-220 (`node tools/determinism.js 024 216` / `220`: "sequential vs still: DIFFERENT"; 571 pixels at
  x 1093-1517, y 329-498 at 216, a 1 px column at x 1471 at 220; it comes and goes between runs). `fixes/C-024-before.html`,
  `C-024-before.png` (amplified difference, shows the thin edges), `C-024-after.png` (black).
- **What was wrong:** the menu folds back into the pill by shrinking (`scale` .15, with a fade). While it shrinks, the border pixels of the panel land on
  different sub-pixels depending on whether the frame was reached by playing through (the layer was rastered at scale 1 and is only scaled
  down) or by opening the page at that frame (the layer is rastered at the small scale). The recorded video is always played through, so
  it would never have matched a still of the same frame.
- **Cause:** a large text-and-border layer animated with `scale` (a persistent compositor transform). `will-change: transform` was tried and made it worse
  (the scale-in frames became blurry because the layer is then rastered once at 0.15).
- **Lines changed (shots/024.html; the same change in 025, 028, 029 for their menus):**
  before
  ```css
  #menu { ... transform-origin: 368px 288px; opacity: 0; scale: .15; }
  ```
  ```js
  Shot.kf('#menu', 'scale', [[0, 0.15], [9, 0.15], [32, 1, 'outBack'], [196, 1], [224, 0.15, 'inQuart']]);
  ```
  after (the panel grows out of / folds back into the pill as a rounded crop, plus a 14 px rise; no transform scaling of the text)
  ```css
  #menu { ... transform-origin: 368px 288px; opacity: 0; clip-path: inset(232px 192px 0px 368px round 18px); }
  ```
  ```js
  Shot.kf('#menu', 'clipPath', [[0, 'inset(232px 192px 0px 368px round 18px)'], [9, 'inset(232px 192px 0px 368px round 18px)'], [32, 'inset(0px 0px 0px 0px round 18px)', 'outBack'], [196, 'inset(0px 0px 0px 0px round 18px)'], [224, 'inset(232px 192px 0px 368px round 18px)', 'inQuart']]);
  Shot.kf('#menu', 'translate', [[0, '0px 14px'], [9, '0px 14px'], [32, '0px 0px', 'outCubic'], [196, '0px 0px'], [224, '0px 14px', 'inQuart']]);
  ```

## C-023 — one pixel pattern of the send button's arrow depends on how the frame is reached (determinism)

- **Shot / frame:** 023, local frame 74 and 150 (`node tools/determinism.js 023 74`: "sequential vs still ... max diff 6 (15 values)  DIFFERENT"; 5 pixels at
  x 1506-1518, y 527-539, the head of the up arrow). `fixes/C-023-before.html`, `C-023-before.png` (amplified difference of played-through vs opened-directly,
  64 x 64 px crop enlarged 8x), `C-023-after.png` (black).
- **What was wrong:** the arrow head of the send button is drawn one antialiasing step differently in a played-through run than in a directly opened still
  (at some frames, not at others).
- **Cause:** the button got a pop-in with a `scale` animation (0.3 -> 1) that is kept for the whole shot (fill: both). `.send::after` is the arrow head, a box
  rotated by 45 degrees; under a persistent scale animation Chrome rasters it differently depending on history. The same element with a `translate`
  animation is stable (checked at frames 60, 74, 120, 150, 199).
- **Line changed (shots/023.html, script):**
  before `Shot.kf('#send', 'scale', [[0, 0.3], [46, 0.3], [58, 1, 'outBack']]);`
  after  `Shot.kf('#send', 'translate', [[0, '0px 14px'], [46, '0px 14px'], [58, '0px 0px', 'outBack']]);`

---

Remaining known noise (not fixed): `determinism.js` can still show 5-30 pixels of antialiasing noise at single frames of 055 (f10) and 057 (f52) while a
scaled element (the robot's squash, the knob pop) is mid-animation; it changes from run to run and the maximum difference is a few levels.
