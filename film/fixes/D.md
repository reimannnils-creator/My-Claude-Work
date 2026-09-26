# Fixes — builder D (shots 059–079)

Real bugs found in the review loop (stills), with before/after.

## D1 — 059, f140–179: the label "110 Hz" never shrinks; the sample dots never flash orange

- **Shot / frame:** 059 "One wave", last frame f179 (F10500), handoff to 060.
- **What was wrong:** at the end of 059 the label `110 Hz` should have shrunk
  from 48 px to 28 px to become the frequency label of the first row in 060.
  It stayed 48 px (x 250–420 instead of 250–351), so the cut 059 → 060 would
  jump. Also the 41 sample dots were meant to flash orange when the tracing
  dot passes them; they only grew and stayed white.
- **Cause:** `Shot.kf` passes the property name straight into a Web Animations
  keyframe (`o[prop] = value`). Web Animations only knows camelCase names for
  standard CSS properties (`fontSize`, `backgroundColor`); a hyphenated name
  like `'font-size'` is not an error — the keyframe is silently ignored.
  Custom properties (`--x`) and one-word properties (`left`, `opacity`) work,
  which is why it went unnoticed.
- **Fix (shots/059.html):**
  - `Shot.kf('#hz', 'font-size', [[138, '48px'], [176, '28px', 'inOutCubic']]);`
    → `Shot.kf('#hz', 'fontSize', [[138, '48px'], [176, '28px', 'inOutCubic']]);`
  - `Shot.kf(d, 'background-color', [[p - 1, '#d8d8d0'], ...]);`
    → `Shot.kf(d, 'backgroundColor', [[p - 1, '#d8d8d0'], ...]);`
- **Files:** `fixes/D-059-before.html`, `fixes/D-059-before.png` (f179: big
  label), `fixes/D-059-after.png` (f179: identical to 060 f0).
- **Note for everyone:** use camelCase in `Shot.kf` for standard CSS
  properties (`fontSize`, `backgroundColor`, `clipPath`, `borderColor`...).
- **Follow-up (coordinator):** lib/shot.js now translates hyphenated names
  itself, so `'font-size'` works too. 059 keeps the camelCase names; the
  reference shot 033 (`'border-color'` in two `Shot.kf` calls) had the same
  silent no-op before the lib fix.
