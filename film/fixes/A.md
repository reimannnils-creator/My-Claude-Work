# Fixes — builder A (shots 001–016)

Real bugs found in the review loop (stills), with before/after.
The clearest one is A1.

## A1 — 012, f0: the answer arrives, but the page is empty

- **Shot / frame:** 012 "The answer streams", f0 (F1921), right after 011
  ended on a page full of scrolling code.
- **What was wrong:** the three columns of code should fill the page from the
  first frame (the stream continues from 011). The still showed an empty black
  page with only Blink's loose orange characters in it; code appeared only as
  single lines creeping in at the very bottom edge, and the page filled up
  only after several seconds.
- **Cause:** the columns are drawn on a canvas. Line `k` of a column sits at
  `y = 692 + 8 + k * lh - off` — lines enter at the bottom and move up as the
  scroll offset `off` grows. The loop started at the first line of the
  *scrolled text*, `first = Math.floor(off / lh)`, which is the line that is
  at the bottom edge right now. Every line above it (the ones that should
  fill the page) was never drawn; at `off = 0` the loop began exactly at the
  bottom edge of the canvas.
- **Fix (shots/012.html, in `draw`):**
  - `const first = Math.floor(off / c.lh);`
    → `const first = Math.floor((off - 700) / c.lh) - 1;         // the page is full from f0`
  - `for (let k = first; k < first + Math.ceil(692 / c.lh) + 2; k++) {`
    → `for (let k = first; k < first + Math.ceil(692 / c.lh) + 3; k++) {`
  - `const y = 692 + 8 + k * c.lh - off;` → `const y = 700 + k * c.lh - off;` (same value)
  (negative `k` wrap around the source text, so there is always code above.)
- **Files:** `fixes/A-012-before.html`, `fixes/A-012-before.png` (f0: empty
  page, orange dots only), `fixes/A-012-after.png` (f0: three full columns).

## A2 — 001, f166–199: the three window dots are drawn as three thin vertical bars

- **Shot / frame:** 001 "Power on", from f166 (F167) when the title bar has
  wiped in; the same `.term` chrome is in 001–013.
- **What was wrong:** the title bar should show three hollow circles
  (14 × 14 px) at x 178/202/226. The still showed `| | |`: three 2 px strokes.
- **Cause:** `lib/theme.css` sets `.stage * { position:absolute }` and then
  `.stage span, .stage b, .stage i, .stage em { position:relative }` so inline
  styling stays in the text flow. The window dots are `<i>` elements
  (`.term .bar i`), so they became *inline* boxes: `width`/`height` are
  ignored for inline boxes, only the 2 px left/right borders remained.
- **Fix:** first locally (`#term .bar i { position: absolute; }` in every shot
  with a `.term`); reported, and lib/theme.css now has
  `.term .bar i { position: absolute; }` (and the same for `.browser`), so the
  local rules were removed again.
- **Files:** `fixes/A-001b-before.html` (renders correctly now, because the lib
  is fixed), `fixes/A-001b-before.png` (bar crop, 2×), `fixes/A-001b-after.png`.

## A3 — 013, f0–60: Blink's characters float outside the terminal window

- **Shot / frame:** 013 "Out of the code", f0 (F2101) until the characters
  have flown into the block (~f60).
- **What was wrong:** the loose orange characters must stay *inside* the page
  of the terminal (in 012 they are drawn on the page canvas, which clips
  them). In 013 several of them hung in the black above the window's title
  bar at f0 — a visible jump from 012's last frame, where they were hidden.
- **Cause:** in 013 the characters are DOM elements (they fly and fuse into
  Blink), placed in the world layer next to the window instead of inside the
  page area; their start positions (continued from 012's drift) are partly
  above the page, and nothing clipped them.
- **Fix (shots/013.html):** wrapped them in a clip of the page area:
  - `<div id="glyphs"></div>`
    → `<div id="clip"><div id="pc"><div id="glyphs"></div></div></div>`
  - with `#clip { left: 162px; top: 166px; width: 1596px; height: 692px; overflow: hidden; }`
    and `#pc { left: -162px; top: -166px; … }` (stage coordinates inside).
  Blink himself stays outside the clip, so he can still break out of the window.
- **Files:** `fixes/A-013-before.html`, `fixes/A-013-before.png`, `fixes/A-013-after.png`.

## A4 — 001, f128–199: the title bar never appears, the screen never warms up

- **Shot / frame:** 001 "Power on", f128–199.
- **What was wrong:** the title bar should wipe in from the left and the black
  tube warm up to `#0d0d0d`; the white-hot window edge should cool to
  `--faint`. The bar stayed invisible, the background stayed `#000`.
- **Cause:** the same trap as D1 (found independently): `Shot.kf` passed the
  property name straight into a Web Animations keyframe, which only knows
  camelCase names; `'clip-path'`, `'background-color'`, `'border-color'`,
  `'box-shadow'` were silently ignored. (lib/shot.js now converts them.)
- **Fix (shots/001.html):** `'clip-path'` → `'clipPath'`,
  `'background-color'` → `'backgroundColor'`, `'border-color'` → `'borderColor'`,
  `'box-shadow'` → `'boxShadow'`.
- **Files:** `fixes/A-001a-before.html`, `fixes/A-001a-before.png` (f166: no
  bar), `fixes/A-001a-after.png` (f166: bar wiped in).
  (The before file renders correctly now, since lib/shot.js converts the names.)

## Known, not fixed

- 004: `tools/determinism.js 4 60` — sequential == still (identical), but
  "jump from frame 0 straight to 60" differs in ~200 pixel values (max 17/255):
  the 3D plane is rasterised at scale 13 on frame 0 and Chrome keeps that
  raster scale for a jump. The recorder steps frame by frame, so the film is
  not affected.
