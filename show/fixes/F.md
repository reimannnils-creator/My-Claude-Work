# Fixes found by builder F (shots 043-052, scene 6 "Effort")

All "before" files run from `fixes/` (same `../lib` paths). Stills: `F-NNN-before.png` / `F-NNN-after.png` (full size, frame given below).
The shots are generated from one source (`dial` code shared by 043-052, the chat "world" shared by 044/045); the finished `shots/NNN.html` files are
standalone. While the shots were still being written the first drafts were overwritten, so every before-file was rebuilt from the finished shot by
putting back exactly the lines listed under "line changed" (nothing else differs between a before-file and its shot).
The `Dial.sync` / `dial` code is inlined in every dial shot (043-052); the line numbers below are therefore given by content, not by number.

---

## F-050 — the slider handle is on the empty stage on the very first frame

- **Shot / frame:** 050, local frame 0 (and every frame up to 22, when it is meant to fade in at 22-32). `fixes/F-050-before.html`, `F-050-before.png`, `F-050-after.png`.
- **What was wrong:** the shot starts on 049's last frame (the robot alone). In the before still a small orange handle with its glow floats above the robot's head, a hard jump against 049 and a second object on a stage that should only contain him.
- **Cause:** one animation per property per element (SHOT_GUIDE section 1). The handle got its fade-in as `Shot.kf('#handle', 'opacity', [[0,0],[22,0],[32,1]])` and, later in the same script, the "everything fades out at the end" loop called `Shot.kf(id, 'opacity', [[0,1],[134,1],[156,0]])` for `#handle` as well. The second animation replaces the first (fill: both), so from frame 0 the handle had opacity 1 and the entrance never happened.
- **Lines changed (shots/050.html, script):**

  before
  ```js
  Shot.kf('#handle', 'opacity', [[0, 0], [22, 0], [32, 1, 'outCubic']]);
  ...
  [['#floor', 138], ['#grp', 134], ['#handle', 134]].forEach(([id, t]) => Shot.kf(id, 'opacity', [[0, 1], [t, 1], [t + 22, 0, 'inOutSine']]));
  ```
  after (one animation with all keys, the handle removed from the loop)
  ```js
  Shot.kf('#handle', 'opacity', [[0, 0], [22, 0], [32, 1, 'outCubic'], [134, 1], [156, 0, 'inOutSine']]);
  ...
  [['#floor', 138], ['#grp', 134]].forEach(([id, t]) => Shot.kf(id, 'opacity', [[0, 1], [t, 1], [t + 22, 0, 'inOutSine']]));
  ```

---

## F-049 — the robot looks left on the last frame, then forward on the first frame of the next shot

- **Shot / frame:** 049, local frame 199 (the eyes have been drifting since frame 164). `fixes/F-049-before.html`, `F-049-before.png`, `F-049-after.png`.
- **What was wrong:** 049's last frame must equal 050's first frame (the robot alone, eyes forward). In the before shot the eyes sit at `--lx = -0.77` (looking at the empty left end of the battery) on the last frame; 050 starts at `--lx = 0`. PSNR between 049 f199 and 050 f0: 33.8 dB before, 90.3 dB after (the rest is the one-frame step of the idle blink).
- **Cause:** the robot's eyes follow the right end of the drained meter in `Clock.on` (`--lx = clamp((edge - 960) / 560)`). The meter is empty from frame 93 on, so the end stays at the left end, and the only fade-out in that line was for `--ly`; `--lx` was never brought back to 0 before the shot ends.
- **Line changed (shots/049.html, `Clock.on`):**

  before
  ```js
  b.style.setProperty('--lx', (k * Math.max(-0.95, Math.min(0.95, (edge - 960) / 560))).toFixed(3));
  ```
  after
  ```js
  b.style.setProperty('--lx', (k * (1 - Ease.prog(fi, 164, 184, 'inOutSine')) * Math.max(-0.95, Math.min(0.95, (edge - 960) / 560))).toFixed(3));
  ```

---

## F-048 — the gauges and the check boxes do not move with the dial

- **Shot / frame:** 048, local frame 100 (every frame from 28 on). `fixes/F-048-before.html`, `F-048-before.png`, `F-048-after.png`.
- **What was wrong:** the mini dial runs from Low to Max, the robot's eyes grow, but the "thorough" tube stays at its 10 % start, the "speed" tube stays full and none of the six boxes is ticked (before still). Only the progress bar (computed in JS) reacted.
- **Cause:** custom property inheritance. The tubes and the tick marks are drawn in pure CSS from `--dial` (`height: calc((.1 + var(--dial) * .9 / 270) * 100%)`, `scale: clamp(0, calc((var(--dial) - var(--thr)) / 16), 1)`). `--dial` is animated on `#rig`, but the two sides (`#zl`, `#zr`) were siblings of `#rig`, not children, so they never saw it and used the registered initial value 0.
- **Change (shots/048.html, body):** the blocks `<div id="zl">...</div>` and `<div id="zr">...</div>` moved from before `<div id="rig">` to inside it (before `<div id="hw">`). No CSS or script line changed.

---

## F-048b — the "check marks" are vertical bars

- **Shot / frame:** 048, local frame 60 (every frame from 34 on, once the first box is ticked). `fixes/F-048b-before.html`, `F-048b-before.png`, `F-048b-after.png`.
- **What was wrong:** the ticks in the six boxes are an orange bar with a hook at the bottom instead of a check mark.
- **Cause:** the mark is an `<i>` with `width/height`, two borders and `rotate: 45deg`. theme.css gives `.stage span, b, i, em` `position: relative`, i.e. they stay inline: `left/top/width/height` are ignored, only the two borders of an empty inline box are drawn.
- **Line changed (shots/048.html, `.cb .ck` rule):**

  before
  ```css
  .cb .ck { left: 12px; top: 1px; width: 13px; height: 25px; border-right: 6px solid var(--acc); border-bottom: 6px solid var(--acc); rotate: 45deg; transform-origin: 70% 70%;
  ```
  after
  ```css
  .cb .ck { position: absolute; display: block; left: 12px; top: 3px; width: 13px; height: 24px; border-right: 6px solid var(--acc); border-bottom: 6px solid var(--acc); rotate: 45deg; transform-origin: 50% 50%;
  ```

---

## F-047 — a hard-edged rectangle appears around the robot at Max

- **Shot / frame:** 047, local frame 586 (the flare when the pointer reaches Max; also 49 f94-97 before its fix). `fixes/F-047-before.html`, `F-047-before.png`, `F-047-after.png`.
- **What was wrong:** the soft orange glow around the robot is cut off in a rectangle (x 1120-1500, y 300-810 in the before still), a visible box inside the ring.
- **Cause:** the robot's body glow is `box-shadow: 0 0 calc(size * .16px * var(--glow))`. `--glow` is 3.0 at Max (`.rx`), and I multiplied it by a flare factor of up to 2.3 (`1.4 + 0.3 * i`), i.e. `--glow` = 6.9 and a blur radius of 331 px for a 300 px robot. Chrome clips a shadow that large to a box a few tens of pixels beyond the element (checked: with the flare capped at 1.4, i.e. a blur of about 200 px, the shadow is round again). Same mistake in 049 at the moment the meter runs dry (flare 2.2 on a dial value of 270).
- **Lines changed (shots/047.html, script; and `--gp` flare of 2.2 -> 1.3 in shots/049.html):**

  before
  ```js
  ARR.forEach((a, i) => gk.push([a, 1], [a + 3, 1.4 + 0.3 * i, 'outCubic'], [a + 26, 1, 'inOutSine']));
  gk.push([690, 1], [700, 1.6, 'outCubic'], [740, 1, 'inOutSine']);
  ```
  after
  ```js
  ARR.forEach((a, i) => gk.push([a, 1], [a + 3, 1.25 + 0.05 * i, 'outCubic'], [a + 26, 1, 'inOutSine']));
  gk.push([690, 1], [700, 1.12, 'outCubic'], [740, 1, 'inOutSine']);
  ```

---

## F-045 — a detent lights up before the pointer exists

- **Shot / frame:** 045, local frame 10 (until the pointer appears at 56; the same in 051 from 16 to 50). `fixes/F-045-before.html`, `F-045-before.png`, `F-045-after.png`.
- **What was wrong:** the first frames of 045 must equal the last frame of 044 (the list with five grey rows). In the before still the word "Low" is already orange although the ring, the pointer and the dial do not exist yet.
- **Cause:** `Dial.sync` lights a label when the dial value is within 30 of it, multiplied by "is the pointer out" (`--nsc`). The value `--dial` lives on the rig, `--nsc` (the pointer's grow-in) on the dial element, but both were read from the rig, where `--nsc` is never set and so has its registered initial value 1: the pointer always counted as "out", and with `--dial = 0` the Low label (and the Low tick) lit from the first frame.
- **Lines changed (inlined dial code, function `sync`):**

  before
  ```js
  const cs = getComputedStyle(src || d.dfx);
  const v = parseFloat(cs.getPropertyValue('--dial'));
  update(d, v, clamp(parseFloat(cs.getPropertyValue('--nsc'))));
  ```
  after
  ```js
  const v = parseFloat(getComputedStyle(src || d.dfx).getPropertyValue('--dial'));
  update(d, v, clamp(parseFloat(getComputedStyle(d.dfx).getPropertyValue('--nsc'))));
  ```

---

## F-044b — the pointer that does the clicking is invisible

- **Shot / frame:** 044, local frame 84 (frames 20-199; the pointer is also in 045 until frame 12, same line). `fixes/F-044b-before.html`, `F-044b-before.png`, `F-044b-after.png`.
- **What was wrong:** the narration says "click the model name, then choose Effort", the menu opens and the Effort row lights up, but there is no pointer on the screen (before still); the rings of the two clicks appear on their own.
- **Cause:** the arrow is built from two empty `<b>` / `<i>` elements with `clip-path`; theme.css makes `.stage b, .stage i` `position: relative`, so they are inline boxes and `width` / `height` / `left` / `top` have no effect: nothing was drawn.
- **Line added (world rules in the style block of shots/044.html and shots/045.html):**

  before
  ```css
  #ptr i { left: 0; top: 0; width: 30px; height: 44px; background: #d8d8d0; clip-path: polygon(...); }
  ```
  after
  ```css
  #ptr b, #ptr i { position: absolute; display: block; }
  #ptr i { left: 0; top: 0; width: 30px; height: 44px; background: #d8d8d0; clip-path: polygon(...); }
  ```

---

## F-044 — frame 199 is not the same picture when the shot is played as when it is opened directly

- **Shot / frame:** 044, local frame 130 and every frame after 48 (checked 100, 130, 199). `fixes/F-044-before.html`, `F-044-before.png` (reached by playing frames 0..199), `F-044-before-direct.png` (opened with `?f=199`), `F-044-before-diff.png` (difference, amplified 10x), `F-044-after.png`.
- **What was wrong:** `node tools/determinism.js 44 130` reported `sequential vs still: max diff 24 (456 values) DIFFERENT` (the up arrow of the send button and the chevron of the model pill are drawn at a slightly different sub-pixel position). That is the film rendering differently from the stills used for review; after the first half of the fix the pill chevron was still different (max diff 20, 161 values).
- **Cause:** `#send` and `#pill` were revealed with `Shot.kf(..., 'scale', [[0,0],...,[1,'outBack']])`. A transform animation that has run through intermediate scales leaves the element on its own raster layer, and the rotated `::before` / `::after` (arrow, chevron) are rasterised with a different sub-pixel phase than in a frame that never saw the animation.
- **Lines changed (shots/044.html, script):**

  before
  ```js
  Shot.kf('#send', 'scale', [[0, 0], [30, 0], [42, 1, 'outBack']]);
  Shot.kf('#pill', 'scale', [[0, 0], [34, 0], [46, 1, 'outBack']]);
  ```
  after (clip-path reveals; the pill's reveal ends wider than the pill, because a clip-path of exactly `inset(0)` would cut off its orange glow)
  ```js
  Shot.kf('#send', 'clipPath', [[0, 'inset(100% 0 0 0 round 16px)'], [30, 'inset(100% 0 0 0 round 16px)'], [42, 'inset(0% 0 0 0 round 16px)', 'outCubic']]);
  Shot.kf('#pill', 'clipPath', [[0, 'inset(0 100% 0 0 round 28px)'], [34, 'inset(0 100% 0 0 round 28px)'], [48, 'inset(-30px -30px -30px -30px round 28px)', 'outCubic']]);
  ```
  After: `determinism.js 44 60`, `44 100`, `44 130`, `44 199` all report max diff 0.

---

## F-052 — the last frame of the scene is not an empty stage

- **Shot / frame:** 052, local frame 99 (the last frame of scene 6; from frame 46 on). `fixes/F-052-before.html`, `F-052-before.png`, `F-052-after.png`; `*-amp.png` are the same stills with the contrast stretched (levels 4 %-8 %) so that the strip is visible.
- **What was wrong:** the scene must end on plain `#0d0d0d`. The robot hops out to the left, but not far enough: his body is off screen, his glow is not, so a 24 px wide strip at the left edge (x 0-23, y 365-675) is a little lighter than the background (pixel values 12-17 instead of 13). Scene 7 starts on an empty stage; the cut would show the strip.
- **Cause:** the second exit hop landed at `--x = -1130`, i.e. the robot's centre 170 px left of the stage, the right edge of his body 50 px outside, and the soft glow (a shadow of about 40 px) reaches back in.
- **Line changed (shots/052.html, script):**

  before
  ```js
  { f: 26, x: -1130, y: 0, dur: 20, h: 50, gain: 0.45 }
  ```
  after
  ```js
  { f: 26, x: -1330, y: 0, dur: 20, h: 50, gain: 0.45 }
  ```
  After: the frame is exactly one colour (min = max = 0.0509804).
