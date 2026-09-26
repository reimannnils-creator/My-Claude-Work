# Fixes — builder A (shots 001–016)

Real bugs found in the review loop (stills), with before/after.

## A1 — 001, f166–199: the three window dots are drawn as three thin vertical bars

- **Shot / frame:** 001 "Power on", from f166 (F167) when the title bar has
  wiped in; the same `.term` chrome is used in 001–014.
- **What was wrong:** the title bar of the terminal should show three small
  hollow circles (14 × 14 px) at x 178/202/226. The still showed `| | |`:
  three 2 px vertical strokes squeezed together at the left of the bar.
- **Cause:** `lib/theme.css` sets `.stage * { position:absolute }` and then
  `.stage span, .stage b, .stage i, .stage em { position:relative }` so inline
  text styling stays in the text flow. The window dots are `<i>` elements
  (`.term .bar i`), so they became *inline* relative elements: `width`/`height`
  are ignored for inline boxes, only the 2 px left/right borders remain, and
  `left`/`top` merely nudge them. Nothing on screen errors — a circle silently
  turns into a bar. (No reference shot used `.term`, so it went unnoticed.)
- **Fix (shots/001.html, and the same rule in every shot with a `.term`):**
  - added `#term .bar i { position: absolute; }`
- **Files:** `fixes/A-001b-before.html`, `fixes/A-001b-before.png` (crop of the
  bar, 2×), `fixes/A-001b-after.png`.
- **Suggestion for lib/ (not changed):** in theme.css, `.term .bar i,
  .browser .bar i { position: absolute; }`.

## A2 — 001, f150–199: the title bar never appears, the screen never warms up

- **Shot / frame:** 001 "Power on", f128–199.
- **What was wrong:** the title bar was meant to wipe in from the left
  (f128–166) and the black tube to warm up to the film background `#0d0d0d`;
  the white-hot window edge was meant to cool to `--faint`. In the stills the
  bar stayed invisible and the background stayed `#000`.
- **Cause:** the same trap as D1 (found independently): `Shot.kf` passes the
  property name straight into a Web Animations keyframe, which only knows
  camelCase names. `'clip-path'`, `'background-color'`, `'border-color'`,
  `'box-shadow'` were silently ignored.
- **Fix (shots/001.html):**
  - `Shot.kf('#term .bar', 'clip-path', …)` → `Shot.kf('#term .bar', 'clipPath', …)`
  - `Shot.kf('.stage', 'background-color', …)` → `Shot.kf('.stage', 'backgroundColor', …)`
  - `'border-color'` → `'borderColor'`, `'box-shadow'` → `'boxShadow'`
- **Files:** `fixes/A-001a-before.html`, `fixes/A-001a-before.png` (f166: no
  bar), `fixes/A-001a-after.png` (f166: bar wiped in).
- **Note:** shot 033 (scene 6) still has `Shot.kf(…, 'border-color', …)` for
  the orange badge highlight, so that highlight never shows.
