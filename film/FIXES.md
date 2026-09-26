# Fixes — real bugs found by looking at our own frames

Every entry was found in review (stills at 0 / 25 / 50 / 100 %, determinism
checks, test renders) and fixed. Before/after files and stills are in
`fixes/`. Entries from the parallel shot builders are in `fixes/A.md` …
`fixes/E.md` and summarised at the end.

## #1 — Blink slides straight through the code line (shot 039) ← the story of scene 13

- **Found:** test render of scene 6, shot 039, local frame 40 (F6921).
  Contact sheet `render/stills/039.png`, bottom-left frame.
- **What was wrong:** while the line `border-radius:24px;` fades out, Blink
  glides from the right to the start position of scene 7 — and halfway he
  is still 250 px tall and passes right through the text.
- **Cause:** size, height and position were animated over the same 60
  frames (6 → 66). He only became small at the very end:
  ```js
  Shot.kf(b, '--size', [[6, 360], [66, 200, 'inOutCubic']]);
  Shot.kf(b, '--bx', [[6, 1400], [66, 300, 'inOutCubic']]);
  Shot.kf(b, '--by', [[6, 720], [66, 780, 'inOutCubic']]);
  ```
- **Fix:** he shrinks and hops down in 24 frames, the glide still takes 60,
  so he is small before he reaches the text (and the floor is 20 px lower):
  ```js
  const shrink = 24;
  Shot.kf(b, '--bx', [[6, 1400], [66, 300, 'inOutCubic']]);
  Shot.kf(b, '--size', [[6, 360], [6 + shrink, 200, 'inOutCubic']]);
  Shot.kf(b, '--by', [[6, 720], [6 + shrink, 800, 'inOutCubic']]);
  ```
  `const shrink = 24;` (was effectively 60) is the live code line of shot 084.
- **Before/after:** `fixes/01-039-before.html` (the original file, still
  playable: `fixes/01-039-before.html?f=40`), `fixes/01-039-before.png`,
  `fixes/01-039-after.png`.

## #2 — the same frame differed by a few levels depending on how it was reached

- **Found:** tools/determinism.js — shot 034 frame 150 played through
  (`?rec`, frames 0…150) vs opened directly (`?f=150`): 676 pixels differed,
  by at most 3 of 255, around the dashed corner guide.
- **Cause:** Chromium re-rasterises only the invalidated parts of a layer
  ("partial raster"), so anti-aliasing depended on the history of frames.
- **Fix:** `--disable-partial-raster` for every browser the film uses
  (record.js, tools/stills.js). Afterwards: pixel-identical.

## #3 — the first second of a shot showed the wrong frame in the recording

- **Found:** recording shot 080 twice gave different videos (PSNR 30 dB on
  frames 0–24). Frame 0 must be black, but showed the contact sheet already
  half built (`fixes/03-080-f0-before.png` vs `fixes/03-080-f0-after.png`).
- **Cause:** the shot waits for twelve miniature iframes to load (~1 s).
  Meanwhile its Web Animations were playing on the compositor thread. When
  the clock then paused them and set their time, the compositor ignored the
  seek for a while and kept showing its own state.
- **Fix (lib/clock.js):** no animation may ever run on its own. CSS
  animations start with `animation-play-state: paused !important`, and
  `Element.prototype.animate` is wrapped so every Web Animation is paused the
  moment it is created. Only the clock moves them. Afterwards two recordings
  are bit-identical and every frame is identical via `?rec` and `?f=`.

## #4 — `?f=` stills never reported "ready" to the review tools

- **Found:** tools/determinism.js timed out on every `?f=` still after a
  change that waits two painted frames before reporting "ready".
- **Cause:** Playwright's `waitForFunction` polls with
  `requestAnimationFrame` — which the controlled clock replaces with a queue
  that is only flushed on the next `__setFrame`. A still never has one.
- **Fix:** in still mode the clock hands the real `requestAnimationFrame`
  back after rendering; the tools poll every 50 ms.

## #5 — the voice pipeline hung on Blink's pitched lines

- **Found:** `npm run voice` stopped at line n35 (a Blink line).
- **Cause:** ffmpeg's soxr resampler hangs when it follows `atempo` in this
  filter chain (`asetrate,aresample,atempo,aresample=48000:resampler=soxr`).
- **Fix (voice/voice.js):** the default resampler with a longer filter
  (`aresample=48000:filter_size=64`).

## #6 — shot 033: labels of the exploded view were unreadable

- **Found:** stills of 033 at frames 150–212: the four labels lived in the
  same 3D space as the layers, were skewed by the perspective and piled on
  top of each other.
- **Fix:** a flat legend on the left (1 box, 2 border-radius, 3 eyes,
  4 background) and small numbered badges that follow one point of each
  layer; the badge positions are projected with the same maths as the CSS
  perspective (`rotateX · rotateY`, perspective 1700 px).

## #7 — shot 033: black blocks inside the 3D view

- **Found:** still of 033 frame 60.
- **Cause:** the "corner arcs only" layer was made by covering the middle of
  a rounded outline with background-coloured pseudo-elements; in 3D those
  covers became visible black slabs in front of the colour layer.
- **Fix:** four separate corner elements, each with two borders and one
  rounded corner — nothing to cover up.

## #8 — shot 033 threw "Offsets must be monotonically non-decreasing"

- **Found:** page error printed by tools/stills.js.
- **Cause:** a label fading in at frame 200 with keys `[f + 6, 1], [200, 1]`
  — a key at 206 before a key at 200.
- **Fix:** labels now fade out after the last one has appeared (keys 212/224).

## #9 — window dots were thin lines (every terminal and browser window)

- **Found:** by builder B in the stills of scene 5 (and reported): the three
  dots in the title bar of `.term` / `.browser` windows rendered as thin
  vertical lines, also in the HOME TERMINAL of scenes 1 and 16.
- **Cause:** lib/theme.css makes every `i` inside the stage
  `position: relative` (inline), so the dots' width, height and left were
  ignored.
- **Fix (lib/theme.css):** `.term .bar i` and `.browser .bar i` get
  `position: absolute`.

## #10 — hyphenated properties in `Shot.kf` did nothing

- **Found:** shot 087 — the red box that marks the bug never turned green;
  shot 083's cause lines never got their red background.
- **Cause:** Web Animations expect camelCase property names in keyframes
  (`borderColor`); `'border-color'` is silently ignored.
- **Fix (lib/shot.js):** `Shot.kf` converts hyphenated names to camelCase
  (custom properties `--x` stay as they are).

## #11 — mosaic shots took almost a minute to load

- **Found:** by builder E: shot 093 (10 × 10 mosaic of all shots) reached
  "ready" only after 51 s, beyond the recorder's 30 s timeout.
- **Cause:** miniatures of shots that themselves embed miniatures (028–031,
  072–087 …) loaded whole chains of pages: a tile of 031 loaded 030, which
  loaded 029, which loaded 028, which loaded a wall of shots.
- **Fix (lib/shot.js):** a shot that is itself a miniature does not nest
  further; `Shot.iframe` draws an empty tile instead. The recorder's load and
  ready timeouts were raised to 180 s and it polls "ready" every 50 ms.
