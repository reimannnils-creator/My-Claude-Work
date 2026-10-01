# Fixes by builder I (shots 083-090, scene 11 "The switch quiz")

Every "before" file still works from `fixes/` (same `../lib` paths). The before/after stills are next to it
(`I-083-before.png`, `I-083-after.png`, ...). Frames are local frames of the shot (0-based). The shots of this scene
are written by one generator whose shared CSS is pasted into every shot, so the same three lines exist in 083-088
(the dots also in 089's residue); the before files were rebuilt from the final shot 083 by reverting exactly the
lines listed here (the originals were fixed in place right after the review stills showed the problem).

## 1. Shot 083, frames 0-79 (the empty stage): the MODEL and EFFORT slots are visible before they draw themselves

- Before: frame 0 and frame 30 show nine dark rounded panels (4 below, 5 above) behind the typed "QUIZ"; the scene is
  supposed to start on a plain `#0d0d0d` stage (SHOT_GUIDE section 1, scene borders).
- Cause: the slot draws itself with the custom property `--draw` (0 -> 1). `--draw` drove only the SVG outline
  (`stroke-dashoffset`) and the label (`opacity`). The panel fill `#101010` and the glow of the slot element itself
  did not depend on it, so at `--draw: 0` the fill was still painted.
- Lines (shots/083.html, CSS, rule `.slot`):
  - before: `.slot { height: 88px; border-radius: 22px;`
  - after:  `.slot { height: 88px; border-radius: 22px; opacity: clamp(0, calc(var(--draw) * 4), 1);`
- Check: 083 f0 is now uniform `#0d0d0d` (YMIN = YMAX); f30 shows only the title.

## 2. Shot 083, frame 133: the slot labels sit at the left edge of their slot instead of in the middle

- Before: "Low", "Medium", "High", ... and "Haiku 4.5", ... start at the left border of the slots.
- Cause: the label is a `<span>`; theme.css gives every span inside the stage `position: relative`, which makes it an
  inline box. `width: 100%` and `text-align: center` do nothing on an inline box.
- Lines (shots/083.html, CSS, rule `.slot .t`):
  - before: `.slot .t { left: 0; top: 0; width: 100%; text-align: center; ...`
  - after:  `.slot .t { position: absolute; display: block; left: 0; top: 0; width: 100%; text-align: center; ...`

## 3. Shot 083, frame 199: the four progress dots are thin vertical slivers

- Before: top left of the stage, right of "QUIZ", four hairline ellipses instead of four 24 px circles.
- Cause: the dots are `<i>` elements. theme.css has `.stage i { position: relative; }` (specificity 0,1,1), which beats
  my `.dot { ... }` (0,1,0): an inline box ignores `width` and `height`, only the border is drawn.
- Lines (shots/083.html, CSS):
  - before: `.dot { top: 0; width: 24px; height: 24px; border-radius: 50%; ... }`
  - after:  `#dots .dot { position: absolute; display: block; top: 0; width: 24px; height: 24px; border-radius: 50%; ... }`
    and, for the dots of the answer sheet (shots 088 and 089): `.stage .dot { position: absolute; display: block; width: 24px; ... }`

## Not kept as a before file (the page did not run)

- Shot 087, first render: `SyntaxError: Identifier 'REST' has already been declared` (the shot declared a second
  `const REST` next to the camera's `const REST = [960, 540, 1, 0]`); the page never set `data-ready` and
  `tools/stills.js` waited its full 180 s. Fixed by renaming the shot's constant to `CREST`.
