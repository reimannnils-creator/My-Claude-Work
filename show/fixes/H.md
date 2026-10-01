# Fixes by builder H (scene 10, shots 075-082)

Each "before" file is the shot as it was just before the fix; it still works from this folder (same `../lib` paths).
Stills: `H-NNN-before.png` / `H-NNN-after.png` next to the files.

## 1. Shot 078, local frame 54 (also 50-60): title text of the sliding windows differs between "played through" and "opened directly"

- **What was wrong.** `node tools/determinism.js 78 54` reported `sequential vs still: max diff 30 (2334 values) DIFFERENT`
  (other runs and frames 50-60: max diff 29-82). The differing pixels are only the two window titles ("chat" at x 558-607,
  y 408-423, "Cowork" at the mirrored place): when the frame is reached by playing frames 0..54 the title text is
  painted with a slightly different sub-pixel phase than when frame 54 is opened directly (`?f=54`) or jumped to (`__setFrame(54)`).
  The recorder plays through, so the film would have shown the "wrong" one of the two. See `H-078-diff.png`
  (top: played through, middle: opened directly, bottom: amplified difference).
- **Cause (observed, mechanism is my reading).** The two window groups were moved with the layout property `left`, 
  animated by Web Animations every frame, and the titles are centred text (`text-align:center`) inside them, so the text
  start is a fractional layout position that changes every frame. Played through, the text came out with a different
  sub-pixel phase than a fresh layout at the same value. Moving the groups with `translate` (groups sit at their final
  place in CSS) removes the difference.
- **Lines changed** (`shots/078.html`):
  - before: `Shot.kf('#gl', 'left', eL.map(([f, v, e]) => [f, (v - 640) + 'px', e]));`
    -> after: `Shot.kf('#gl', 'translate', eL.map(([f, v, e]) => [f, (v - 960) + 'px 0px', e]));`
  - before: `Shot.kf('#gr', 'left', eR.map(([f, v, e]) => [f, v + 'px', e]));`
    -> after: `Shot.kf('#gr', 'translate', eR.map(([f, v, e]) => [f, (v - 960) + 'px 0px', e]));`
  - before: `<div class="grp" id="gl">` / `<div class="grp" id="gr">`
    -> after: `<div class="grp" id="gl" style="left:320px">` / `<div class="grp" id="gr" style="left:960px">`
- **Result.** `determinism.js 78 {30,54,56,60,70,80,100}`: sequential vs still 0, jump vs still 0.
  Files: `H-078-before.html`, `H-078-before.png` (played through, frame 54), `H-078-reference.png` (same file, opened directly),
  `H-078-after.png`, `H-078-after-ref.png` (fixed file, played through / opened directly: identical, 0 differing values), `H-078-diff.png`.
- **Rule of thumb for the other shots:** do not animate `left`/`top`/`width` of an element that holds centred text; use `translate`.
  (Moving/resizing boxes whose text is left-aligned, as in 076, 079 and 081, passed the same test at the moving frames.)

## 2. Shot 076, local frame 199 (from 186 on): the orange line stays on the stage after the timeline has faded

- **What was wrong.** At the end of the shot everything of the timeline fades out except the orange "progress" bar:
  at frame 199 a 720 px orange line is still on the stage (x 226-973, y 623-657 differ between before and after), so shot 077
  would not begin on the clean picture it is supposed to start from.
- **Cause.** The fade-out loop skips the three label elements (they have their own opacity keys) with
  `if (id.startsWith('l')) return;` - and the bar's id was `lit`, which also starts with "l", so it was skipped too.
- **Lines changed** (`shots/076.html`; the id was renamed in the four places that use it):
  - before: `.trk id="lit"` -> after: `.trk id="bar"` (`<div class="trk" id="lit"></div>` -> `<div class="trk" id="bar"></div>`)
  - before: `#lit { left: 240px; ...` -> after: `#bar { left: 240px; ...`
  - before: `Shot.kf('#lit', 'scale', ...` -> after: `Shot.kf('#bar', 'scale', ...`
  - before: `['t1', 't2', 'lit', 'n1', ...` -> after: `['t1', 't2', 'bar', 'n1', ...`
- Files: `H-076-before.html`, `H-076-before.png`, `H-076-after.png` (frame 199). (The before file already has the dot landings at y 621;
  that cosmetic change was made in the same edit and is not part of the bug.)

## 3. Shot 079, local frame 0: a sliver of the lid is visible on the first frame

- **What was wrong.** Frame 0 must be the last frame of shot 078 (window "Claude" with the robot on top). In 079 a small orange/grey
  fragment sat at x 1743-1811, y 771-799 (right of the window).
- **Cause.** The lid slab is created with `height: 0` but has a 3 px border; it is rotated -10 deg about the hinge (1770, 800), so
  its border pokes above the clip line (y = 800) before the lid grows out at frame 12.
- **Line added** (`shots/079.html`): `Shot.kf('#slab', 'opacity', [[0, 0], [11, 0], [12, 1, 'step']]);`
  (before: the slab was visible from frame 0).
- Files: `H-079-before.html`, `H-079-before.png`, `H-079-after.png` (frame 0).

## Checked and not a bug

`ui.css` `.lit` has `!important` only on `border-color` (not on `box-shadow`), so an animated `box-shadow` on a `.lit` element works;
`border-color` does not (an animated `borderColor` is overridden). Shot 079 animates `borderColor` of its window, so it does not use `.lit`.
