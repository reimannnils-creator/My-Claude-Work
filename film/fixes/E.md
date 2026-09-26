# Fixes — builder E (shots 088–100)

Real bugs found in the review loop (stills, cut checks, a frame-by-frame
recording check), with before/after. The clearest one is E1.

## E1 — 089, f80: the tracks lock, but the playhead stays white

- **Shot / frame:** 089 "Lock in", f80 (F15881), the downbeat where music and
  voice lock onto the picture and the drums come in.
- **What was wrong:** at the lock the playhead should turn orange and grow
  from the picture track down through all three tracks. The still showed the
  orange flash, but the playhead itself stayed white and stayed short: it
  still stopped under the film strip (y 396) instead of running down through
  the music and voice tracks (y 766). No error anywhere.
- **Cause:** `Shot.kf()` builds a Web Animation (`el.animate(keyframes)`), and
  in Web Animations keyframe objects a normal CSS property must be written in
  camelCase. `'background-color'` and `'clip-path'` are not properties there,
  so the browser silently drops them: both animations ran, changing nothing.
  Custom properties (`'--x'`) keep their hyphens, which is why the rest of the
  film worked. SHOT_GUIDE.md even lists `clip-path` as an example.
  Checked in the browser: animating `'background-color'` red→blue left the
  colour unchanged, `'backgroundColor'` gave purple half way.
- **Fix (shots/089.html):**
  - `Shot.kf('#head', 'clip-path', [[0, 'inset(0 0 370px 0)'], [44, 'inset(0 0 0px 0)', 'inOutCubic']]);`
    → `Shot.kf('#head', 'clipPath', [[0, 'inset(0 0 370px 0)'], [44, 'inset(0 0 0px 0)', 'inOutCubic']]);`
  - `Shot.kf('#head', 'background-color', [[79, '#d8d8d0'], [80, '#ff7a1a', 'step']]);`
    → `Shot.kf('#head', 'backgroundColor', [[79, '#d8d8d0'], [80, '#ff7a1a', 'step']]);`
  (Reported; lib/shot.js now converts hyphenated names itself.)
- **Files:** `fixes/E-089-before.html`, `fixes/E-089-before.png` (f80: white,
  short playhead inside an orange flash), `fixes/E-089-after.png` (f80: orange
  playhead through all three tracks).

## E2 — 088, frame by frame: cells of the film strip vanish in the recording

- **Shot / frame:** 088 "Film strip", from about f20 on (seen at f60, F15661).
- **What was wrong:** played frame by frame with a screenshot per frame (the
  way record.js works), whole cells of the receding film strip, or only their
  film base and shot number, were missing: at f60 cells 018–023 had no film
  base, other runs lost 014 or 017 completely (miniature included). The same
  frame opened directly (`?f=60`) was complete. Max difference recorded vs
  still: 234 of 255 on 76 538 values. Without the miniatures the recording
  was pixel-identical, and 089/092 (miniatures moved in 2D) were fine.
- **Cause:** every cell was its own 3D layer (`translate3d(...) rotateY(...)`
  under a `perspective` parent) with its real miniature (an iframe) inside.
  With the perspective scale of 100 such layers changing on every frame, the
  compositor did not have all of them drawn by the time of the screenshot.
  The film base alone in 3D is fine; iframes inside per-element 3D transforms
  are not.
- **Fix (shots/088.html):** the miniatures moved out of the 3D cells into a
  flat layer `#minis`. Each one is placed on its cell's window with a 2D
  matrix that keeps the window's left edge exact and follows its centre line,
  and is clipped to the true (perspective) shape of the window:
  - `if (!NESTED) mini(tile, s.id, Math.floor(s.frames / 2), ...)` (inside the 3D cell)
    → `m = document.createElement('div'); m.className = 'mini'; minis.appendChild(m); mini(m, s.id, ...)`
  - new per frame: `cl.m.style.transform = \`matrix(${ma}, ${mb}, 0, ${md}, ${xL}, ${tL})\`;`
    and `cl.m.style.clipPath = \`polygon(0px 0px, ${cl.w}px ${vT}px, ${cl.w}px ${vB}px, 0px ${cl.h}px)\`;`
  After: recorded == still at f20, 45, 60, 70, 95, 120 (max diff 0); f170/199
  differ by at most 15/255 on ~100 pixels of one miniature (antialiasing).
- **Files:** `fixes/E-088-before-2.html`, `fixes/E-088-before-2.png` (f60,
  top: recorded, bottom: still — cells without film base), `fixes/E-088-after-2.png`
  (same comparison after the fix: identical).

## E3 — 088 (all iframe shots): the recorder never sees the shot as ready

- **Shot / frame:** 088 at load (first version; would have hit 089, 092–096 too).
- **What was wrong:** `node tools/stills.js 88` ended with `NOT READY` after
  15 s, although the page was ready after 3 s when checked by hand.
- **Cause:** stills.js and record.js waited with `page.waitForFunction(...)`,
  which polls with requestAnimationFrame. clock.js replaces rAF with a queue
  that only runs on the next `Clock.render`. In `?rec` mode the clock renders
  once, at start, and only then sets `data-ready`. A shot without miniatures
  starts before the first poll, so the first check already succeeds; a shot
  with miniatures starts seconds later, the poll's callback waits in the
  queue, runs during that one render (still not ready) and queues itself
  again — and nothing ever renders again.
- **Fix:** first locally (re-render the same frame once when `data-ready`
  appears: `new MutationObserver(...) → Clock.render(Clock.t)`), then reported;
  the tools now poll every 50 ms (FIXES.md #11) and the local workaround was
  removed again.
- **Files:** `fixes/E-088-before.html` (no before still: the page never became
  ready).

## E4 — 096, f179: tiles still falling on the last frame

- **Shot / frame:** 096 "Recede", f179 (F17280), the cut to 097.
- **What was wrong:** the last frame should be the clean home terminal (097
  starts on it); faint tiles were still visible at the right edge, so they
  would vanish in a hard cut.
- **Cause:** the fall of the last tile started at `FALL1 = 150` and lasts
  `DUR = 30` frames: it ends at f180, one frame after the shot.
- **Fix (shots/096.html):** `const FALL0 = 52, FALL1 = 150, DUR = 30;`
  → `const FALL0 = 52, FALL1 = 136, DUR = 30;` (last tile gone at f166).

## Smaller things fixed in review

- 094: the title's block caret took up width, so the finished lines sat 34 px
  left of centre, and both lines had a caret for a moment. The caret now has
  `margin-right: -.6em` (no width) and line 1's caret ends when line 2 starts.
- 090 → 091: Blink's eyes jumped at the cut (`--lx` −0.2 → 0); 091 now starts
  at −0.2. 088 → 089: the orange sync tick popped in at 089 f0; it fades in.
  088 now ends rolling at 1.2 px/frame, like 089 continues.
- Speed (asked by the coordinator): miniatures that cannot be seen are not
  drawn (opacity 0 — every drawn miniature costs the compositor ~9 ms a
  frame): 088 far specks under 12 px (609 → 368 ms/frame at f20), 092
  segments off screen (231 → 158 ms/frame). 093–095 must show all 100 at once
  (~0.7 s per frame, spent compositing ~2400 layers of the 100 documents even
  on an unchanged frame).
