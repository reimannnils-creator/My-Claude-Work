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

## D2 — 073, f0–30: the diagram boxes are already there on top of the three browser windows

- **Shot / frame:** 073 "The pipeline", f10 (F12911) — and every frame before
  the boxes were meant to appear (f30–54).
- **What was wrong:** the three browser windows of 072 are supposed to fold
  into box 1 first; boxes 2–4 ("screenshot", "ffmpeg", "segment") should
  then pop in one after the other. Instead the three boxes sat on top of the
  windows from the very first frame — a visible jump at the cut 072 → 073.
- **Cause:** two `Shot.kf` calls animated the same property (`opacity`) on the
  same element: one for the entrance (0 → 1 at f30–54), a later one for the
  exit (1 → 0 at f140–156). The later animation wins for the whole shot
  (fill: both), so before f140 it held its first value, 1: the entrance
  animation never showed. (SHOT_GUIDE §1: one animation per property.)
- **Fix (shots/073.html):** one animation with all four keys, the second call removed:
  - `if (i > 0) Shot.kf(d, 'opacity', [[24 + i * 6, 0], [36 + i * 6, 1, 'outCubic']]);`
    → `if (i > 0) Shot.kf(d, 'opacity', [[24 + i * 6, 0], [36 + i * 6, 1, 'outCubic'], [140, 1], [156, 0, 'inOutSine']]);`
  - removed: `nodeEls.slice(1).forEach((d) => Shot.kf(d, 'opacity', [[140, 1], [156, 0, 'inOutSine']]));`
- **Files:** `fixes/D-073-before.html`, `fixes/D-073-before.png` (f10: boxes
  over the windows), `fixes/D-073-after.png` (f10: only the folding windows).

## D3 — 064: the Lissajous figure is squeezed to 40 % of its width (and 063's swell was too big)

- **Shot / frame:** 064 "Lissajous", every frame with the figure (e.g. f80, F11301).
  Same root cause in 063 "Surf" (the swell Blink rides).
- **What was wrong:** x is driven by the 110 Hz root, normalised to ±1 so the
  figure fills the scope. It only reached ±0.40: a tall, thin figure
  (x 830–1090 instead of 710–1210).
- **Cause:** the music engine was updated while the shots were being written:
  the drone note got `ampFn: droneLevel` (0.4 while other voices play), and
  `Music.noteValue()` multiplies by it — but `Music.notesAt(t).level` does not
  (`level: env(n, t - n.t0) * n.amp`). Dividing the sample by `level` therefore
  left a factor 0.4. Measured at F11301: `max |noteValue| / level = 0.40`.
- **Fix (shots/064.html):** normalise by the real level, including ampFn:
  - `const xv = root ? Music.noteValue(root.note, t + i / N * WIN) / root.level : ...`
    → `const xv = root ? Music.noteValue(root.note, t + i / N * WIN) / rootLvl : ...`
  - added: `const rootLvl = root ? root.level * (root.note.ampFn ? root.note.ampFn(t) : 1) : 1;`
  - 063: `acc.set(nt, (acc.get(nt) || 0) + n.level / 4);`
    → `const lvl = n.level * (nt.ampFn ? nt.ampFn(tOf(f - k)) : 1);` … `+ lvl / 4`
    (the swell's gain was then raised 300 → 480 to keep its size).
- **Files:** `fixes/D-064-before.html`, `fixes/D-064-before.png` (f80: thin figure),
  `fixes/D-064-after.png` (f80: full 3:2 figure).
- **Suggestion for audio/music.js (not changed):** let `notesAt()` include
  `ampFn` in `level`, so drawing code and sound agree without this workaround.
