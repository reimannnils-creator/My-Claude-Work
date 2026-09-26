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
