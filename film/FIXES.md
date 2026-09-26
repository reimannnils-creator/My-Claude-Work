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

---

# Bugs found by the five shot builders

Each builder reviewed every one of its shots with stills (0 / 25 / 50 /
100 %), compared the last frame of every shot with the first frame of the
next, and ran determinism checks. Full write-ups with before/after stills and
the original files are in `fixes/A.md` … `fixes/E.md` and `fixes/*-before.*`.

| id | shot, frame | what was wrong | cause → fix |
|---|---|---|---|
| A1 | 012 f0 | the answer page was empty, code only crept in at the bottom | lines are placed bottom-up but the drawing loop started at the bottom line → `const first = Math.floor((off - 700) / c.lh) - 1;` |
| A2 | 001 f166 | window dots were thin bars | `.stage i` is inline → fixed centrally (#9) |
| A3 | 013 f0–60 | flying characters outside the terminal | clipped to the page area |
| A4 | 001 f128 | title bar never appeared, screen never warmed up | hyphenated names in `Shot.kf` ignored (#10) |
| B1 | 017 f70 | 10-second ticks never appeared | `'clip-path'` ignored → `'clipPath'` (#10) |
| B2 | 018 f10 | 12 of 16 scene numbers never showed | a parent animated from `scale: 1 0` left children unpainted → start from `1 0.001` |
| B3 | 025 | window dots as bars | (#9) |
| B4 | 027 f36 | played-through frame ≠ opened frame | canvas `lineCap` from the previous frame leaked; `clearRect` erases pixels, not state → `ctx.reset()` in 8 canvas shots |
| B5 | 021 f18 | Blink fell through the code line while it typed | he now lands before any text appears |
| B6 | 031 f60 | onion skins composited differently when played through | fade through colour alpha instead of element opacity |
| B7 | 029/030 f0 | cuts broke after the no-nesting change (#11) | 029 redraws the wall itself, 030 rebuilds 029's browser |
| C1 | 052 f93 | Blink squashed flat in mid-air | landing and take-off on the same frame → `f0 += T + DW;` (3 frames on the ground) |
| C2 | 044 f159 | a stray second Blink at the bottom edge | the racer's fade had a single key `[[0, 1]]` → `[[0, 1], [128, 1], [138, 0, 'inOutSine']]` |
| C3 | 056 f0 | "brightest" ring 2.2× too big from the start | before the first key its value applies → start key `[95, '1']` |
| C4 | 046 | one bad keyframe list stopped the rest of the shot | overlapping hop keys threw; the second hop moved to f84 |
| C5 | 041→042, 048→049 | Blink popped sharp at the cut | a camera push scaled a layer containing Blink (blur) → push applied to his own size |
| C6 | 041 | Blink leaned twice as far as intended | peak slope of inOutCubic is 3, not 1.5 |
| D1 | 059 f140 | "110 Hz" label never shrank | `'font-size'` ignored (#10) |
| D2 | 073 f0 | diagram boxes on top of the browser windows from frame 0 | two `Shot.kf` calls animated opacity on one element; the later wins for the whole shot → merged into one |
| D3 | 064 | Lissajous figure squeezed to 40 % | `notesAt().level` leaves out the drone's level automation → `root.level * root.note.ampFn(t)` |
| E1 | 089 f80 | the playhead stayed white at the lock | `'background-color'` ignored (#10) |
| E2 | 088 | film-strip cells vanished when recorded frame by frame | iframes inside per-cell 3D transforms → flat layer with `matrix()` and a trapezoid clip |
| E3 | 088 | the recorder never saw iframe shots as ready | rAF-polled wait vs. the clock's rAF → fixed centrally (#4, #11) |
| E4 | 096 f179 | tiles still falling on the last frame | fall ends at f136 |

In review of the builders' work (central pass over all 100 shots):

- **071 f104–164:** after the subtitle snapped out, two seconds of an almost
  empty frame before it shrank into a browser window → the frame counter and
  subtitle band stay visible during the pull-back and fade out at the very
  end, so 071's last frame equals 072's first.
- **Live code readouts** (`w = 1`, `sec = 408`) dropped their decimals on
  whole numbers and jumped in width → readouts always keep their decimals
  (lib/livecode.js).
