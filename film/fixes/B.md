# Fixes — builder B (shots 017–032)

## B1 · 017 · f70–159 · the 10-second ticks never appear

- **Seen:** `node tools/stills.js 17 --at=159` — the ruler has its 11 minute
  ticks, but the 50 small 10-second ticks between them are missing in every
  frame (before: `fixes/B-017-before.png`, after: `fixes/B-017-after.png`).
- **Probe:** at f159 `getComputedStyle(#minor).clipPath` is still
  `inset(0px 100% 0px 0px)` (the start value from the CSS), and
  `#minor.getAnimations()[0].effect.getKeyframes()` contains offsets and
  easings but **no property at all**.
- **Cause:** `Shot.kf` builds Web Animations keyframe objects as `o[prop] = value`.
  Web Animations only accepts camelCase names there (`clipPath`), so the
  hyphenated CSS name `'clip-path'` is silently ignored — no error, no warning,
  the animation runs with empty keyframes. Custom properties (`--x`) are
  fine because they are written with dashes in both worlds. (The guide's
  list of examples names `clip-path`, and shots/033.html uses `'border-color'`
  in two lines — those animations are dropped the same way.)
- **Fix** (shots/017.html):
  - before: `Shot.kf('#minor', 'clip-path', [[70, 'inset(0 100% 0 0)'], [120, 'inset(0 0% 0 0)', 'inOutCubic']]);`
  - after:  `Shot.kf('#minor', 'clipPath', [[70, 'inset(0 100% 0 0)'], [120, 'inset(0 0% 0 0)', 'inOutCubic']]);`

## B2 · 018 · f10–199 · most scene numbers never show up

- **Seen:** `node tools/stills.js 18 --at=199` — all sixteen segments are up,
  but only the numbers 2, 9, 10 and 11 are drawn; 1, 3–8, 12–16 are missing
  (before: `fixes/B-018-before.png`, after: `fixes/B-018-after.png`).
- **Probe:** at f199 every `.seg .n` has computed `opacity: 1` and the right
  text. The DOM is correct, the picture is not: `tools/determinism.js 18 199`
  gives the same wrong picture whether played through, jumped to or opened
  with `?f=199`.
- **Cause:** each segment pops up with `scale: 1 0 -> 1 1`. At the start of
  the shot the segment's transform is non-invertible (`scale(1, 0)`), and the
  number inside it has its own (paused, composited) opacity animation. Chrome
  skips the child's layer while the parent is flat, and does not paint it
  again once the parent is scaled back up — a compositor bug, deterministic
  but invisible in the DOM. The four that survived are the ones whose layers
  happened to be re-rastered.
- **Fix** (shots/018.html): never start from exactly zero.
  - before: `Shot.kf(seg, 'scale', [[f, '1 0'], [f + 10, '1 1', 'outBack']]);`
  - after:  `Shot.kf(seg, 'scale', [[f, '1 0.001'], [f + 10, '1 1', 'outBack']]);`
  - and in the CSS: `scale: 1 0;` -> `scale: 1 0.001;`
- Rule for the rest of scenes 4–5: scale-ins start at 0.001, never 0.

## B3 · 025 · f14–179 · the browser's three window dots are thin vertical bars

- **Seen:** `node tools/stills.js 25 --at=179` — the address bar of the
  browser window starts with three 2 px vertical strokes instead of three
  round dots (before: `fixes/B-025-before.png`, after: `fixes/B-025-after.png`).
- **Cause:** lib/theme.css has `.stage span, .stage b, .stage i, .stage em
  { position: relative; }` (so inline text styling stays inline). The window
  dots are `<i>` elements, and `.browser .bar i` (and `.term .bar i`) give them
  `width/height/top` and a round border but never set `position`. So they are
  inline boxes: width and height are ignored and only the left and right
  borders of an empty inline box are drawn — two px wide, one line tall.
- **Fix** (shots/025.html, local override; reported to the coordinator for theme.css):
  - before: `#win .url { font-size: 22px; }`
  - after:  `#win .url { font-size: 22px; }` + `#win .bar i { position: absolute; }`
  - (the coordinator then fixed it centrally in lib/theme.css, FIXES.md #9; the local override was removed again)

## B4 · 027 · f36–179 · a frame looks different when played through than when opened directly

- **Seen:** `node tools/determinism.js 27 85` → `sequential vs still: max diff 11 (582 values) … DIFFERENT`.
  The difference is one single pixel row, y = 460: the dashed "-90" guide
  line of the graph (before, played through: `fixes/B-027-before-seq.png`;
  opened directly: `fixes/B-027-before-jump.png`; after, played through:
  `fixes/B-027-after-seq.png`).
- **Cause:** the canvas is redrawn every frame, but a 2D context keeps its
  *state* between frames. Each frame first draws the dashed guide line, and
  later sets `ctx.lineCap = 'round'` to draw the orange curve. Played through,
  frame 85 inherits `lineCap = 'round'` from frame 84, so every 4 px dash gets
  round caps and grows by 3 px; opened directly (`?f=85`, or jumping there),
  the context is fresh and the dashes have butt caps. `clearRect` erases the
  pixels, not the state. So the picture depended on the history of the
  playback — exactly what the clock design forbids.
- **Fix** (shots/027.html, and the same line in every canvas shot of scenes
  4–5: 020, 021, 022, 023, 024, 028, 030):
  - before: `ctx.clearRect(0, 0, 1920, 1080);`
  - after:  `ctx.reset();   // clear AND reset every canvas state (lineCap, dash, alpha, ...)`
- After: `tools/determinism.js 27 85` → `max diff 0 … OK`.

## B5 · 021 · f18–28 · Blink falls through the code line while it is being typed

- **Seen:** `node tools/stills.js 21 --at=24` — Blink (150 px), dropping in
  from above onto box 1 at x 148, covers the file label `shots/021.html` and
  the first typed characters `con` (before: `fixes/B-021-before.png`, after:
  `fixes/B-021-after.png`).
- **Cause:** box 1 sits straight below the start of the code line (both at
  x ≈ 120–220), and the drop (f10–30) overlapped the typing, which the timeline
  fixes at F3621 = f20, and the label fade-in (f14–26).
- **Fix** (shots/021.html): he lands before any text exists; the label waits for the line.
  - before: `const p = Ease.prog(f, 10, 30, 'inQuad');` (landing squash from f30)
  - after:  `const p = Ease.prog(f, 2, 18, 'inQuad');` (landing squash from f18, `land` cue f30 -> f18)
  - before: `Shot.kf('#file', 'opacity', [[14, 0], [26, 1, 'outCubic'], ...`
  - after:  `Shot.kf('#file', 'opacity', [[20, 0], [30, 1, 'outCubic'], ...`

## B6 · 031 · f60–160 · "No surprises" — but the onion skins differ when played through

- **Seen:** `node tools/determinism.js 31 130` → `sequential vs still: max diff 9 (7716 values) … DIFFERENT`
  (f150: max diff 20). The differing pixels are all inside the fading onion-skin
  ghosts of Blink's hop; opened directly (`?f=130`) or jumped to, the frame is
  identical, only the played-through frame differs.
- **Cause:** each ghost faded by setting its element opacity (`--op`, used by
  `.blink { opacity: var(--op) }`) to a new value in every frame. After a
  series of per-frame opacity changes Chrome promotes such elements to their
  own compositing layers, and a layer with group opacity is blended with
  slightly different rounding than the same element painted with opacity in
  one pass. The picture depended on how the frame was reached. (A first guess —
  that the squash/rotation of Blink himself was the cause — was tested with
  squash and rotation switched off: the difference stayed, and it was located
  in the ghosts, not in Blink.)
- **Fix** (shots/031.html): fade the ghosts through the alpha of their colours,
  which only repaints; the element's opacity never changes.
  - before: `g.style.setProperty('--op', op.toFixed(3));`
  - after:  `g.style.setProperty('--ga', op.toFixed(3)); g.style.visibility = op > 0 ? 'visible' : 'hidden';`
  - plus CSS: `.blink.ghost .bk-body { border-color: rgba(122, 60, 16, var(--ga)); }` and the same for the eyes.
- After: `tools/determinism.js 31 80 / 130 / 150` → all `max diff 0 … OK`.

## B7 · 029, 030 · f0 · the cuts from 028 and 029 broke after the miniature change

- **Seen:** after the lib change "a shot shown as a miniature no longer loads
  its own miniatures" (FIXES.md), my cut check (last frame of N vs first frame
  of N+1) went from `max diff 0` to `028 f179 -> 029 f0: max diff 235 (22445 values > 16)`
  and `029 f179 -> 030 f0: max diff 235 (91245 values > 16)`.
- **Cause:** 029 started on an iframe of 028's last frame, and 030 on an iframe
  of 029's last frame, as backdrops for their transitions. Inside those
  iframes, the real miniatures (the wall's 18 shots, the frozen 033) became
  empty placeholder tiles.
- **Fix:** no nested backdrops any more. 029 redraws 028's wall itself (same
  seeded layout, same real miniatures, and now it stays sharp during the dive
  instead of being a scaled-up screenshot); 030 rebuilds 029's final browser
  with its own `Shot.iframe('#page', 33, 120, …)`.
  - before (029): `Shot.iframe('#back', 28, 179, 'left:0;top:0;width:1920px;height:1080px;');`
  - before (030): `Shot.iframe('#back', 29, 179, 'left:0;top:0;width:1920px;height:1080px;');`
- After: `028 -> 029: >16: 106 values` (one stand-in tile, anti-aliasing), `029 -> 030: max diff 121` (only the
  badge's sub-pixel text), both visually identical.
