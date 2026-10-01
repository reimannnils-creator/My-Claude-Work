# Fixes found by builder E (shots 038-042 "Fable / Mythos / The right size" and 068-074 "Claude Design")

All "before" files run from `fixes/` (same `../lib` paths). Stills: `E-NNN-before.png` / `E-NNN-after.png` (full size, frame given below).
For 072, 073 and 042 the before-files were rebuilt from the finished shot by putting back exactly the lines listed under "line changed"
(the first drafts had been overwritten while the shots were still being written); 071 is the file as it was before the fix.

---

## E-071 — the live number changes, the robot's eyes do not (number != picture)

- **Shot / frame:** 071, local frame 100 (and every frame from 34 on, while the line says 96 or anything else but 77). `fixes/E-071-before.html`, `E-071-before.png`, `E-071-after.png`.
- **What was wrong:** the line reads `column-gap:96px;`, the slider handle and the orange fill (children of the rig) show 96, but the two eyes - and the small measuring bracket under them, a child of the robot - stay at the default distance (77), so the handle sits at 96 while the eyes have not moved (see the before still, compare it with the after still). The whole point of the shot - the number is the value he is drawn with - was broken.
- **Cause:** `LiveCode.mount` writes `--cg` on the *rig* element (`#rig`, it contains the robot and the slider) and every child reads it by inheritance (`--cg` is registered with `inherits: true`). But the robot's own CSS rule also declared `--cg: 77`, and an element's own declaration always beats the inherited value, so the eyes never saw the live value. Verified in the page: `getComputedStyle(rig)['--cg']` = `96`, `getComputedStyle(robot)['--cg']` = `77` at f 100. The bracket inherits from the robot, so it showed 77 as well; only the slider and the digits followed the line.
- **Line changed (shots/071.html, the `#b` rule in the style block):**

  before
  ```css
  #b { --size: 300; --bx: 1400; --by: 800; --cg: 77; }
  ```
  after
  ```css
  #b { --size: 300; --bx: 1400; --by: 800; }
  ```
  (For the first 34 frames the eyes keep the default distance of the previous shot's last frame on purpose; that is done with an inline override that is removed again in `Clock.on`, never with a declaration in the stylesheet. After the fix `getComputedStyle(robot)['--cg']` equals the rig's value in every frame.)

---

## E-072 — the design glides into the terminal and disappears behind it

- **Shot / frame:** 072, local frame 244 (the small copy of the design travels from x 330 to 1240 between f 228 and 246). `fixes/E-072-before.html`, `E-072-before.png`, `E-072-after.png`.
- **What was wrong:** the chip "design" is supposed to be the artifact arriving in the terminal, but the small design card vanishes at the terminal's left edge (x 1160) and nothing connects it to the chip that pops up 2 frames later.
- **Cause:** stacking order. The thumbnail and the arrow were written before the terminal in the DOM; the terminal window has an opaque background, so it painted over the thumbnail as soon as it entered the window.
- **Line changed (shots/072.html, order of elements in the body):** the block `<div class="proto win" id="thumb">...</div><div id="arrow"></div><div id="ah"></div>` moved from before `<div class="term" id="term">` to after it (before `<div id="prompt">`).

---

## E-073 — a sliver of the next window is visible on the very first frame

- **Shot / frame:** 073, local frame 0 (and until the panel starts to dock at f 56). `fixes/E-073-before.html`, `E-073-before.png`, `E-073-after.png`.
- **What was wrong:** frame 0 must be exactly the last frame of 072 (terminal, chip, cursor). At the right edge of the stage the left 20 px of the Design panel are visible (x 1880-1920), a hard jump against 072's last frame.
- **Cause:** the panel (`left: 1180px`) was parked off-stage with `translate: 700px 0`, which puts its left edge at 1880, 40 px inside the 1920 px stage.
- **Lines changed (shots/073.html):**

  before
  ```css
  #dp { ...; translate: 700px 0; }
  ```
  ```js
  Shot.kf('#dp', 'translate', [[0, '700px 0px'], [56, '700px 0px'], [88, '0px 0px', 'outCubic']]);
  ```
  after
  ```css
  #dp { ...; translate: 800px 0; }
  ```
  ```js
  Shot.kf('#dp', 'translate', [[0, '800px 0px'], [56, '800px 0px'], [88, '0px 0px', 'outCubic']]);
  ```
  (frame 0 of 073 now differs from the last frame of 072 by 0 pixels outside the subtitle band, checked with a pixel diff.)

---

## E-042 — the dropping model outline cuts through the heading

- **Shot / frame:** 042, local frame 72 (the Sonnet/Opus outlines fall between f 62 and 76). `fixes/E-042-before.html`, `E-042-before.png`, `E-042-after.png`.
- **What was wrong:** the heading "the right size" (56 px, orange) is typed in the middle of the top of the frame, x 889-1361, exactly in the lane the outlines fall through; at f 72 the Opus outline passes over "the ri" and the heading is struck through by its top edge. The robot's hop arc at f 98-120 also gets close to the second line.
- **Cause:** I placed the heading by centring it over the four jobs, without looking at where the outlines come from (they fall from above their jobs, x 665-1620).
- **Lines changed (shots/042.html):**

  before
  ```css
  #t1 { left: 889px; top: 124px; ... }
  #t2 { left: 900px; top: 206px; ... }
  ```
  after
  ```css
  #t1 { left: 140px; top: 84px; ... }
  #t2 { left: 140px; top: 166px; ... }
  ```
  (left-aligned with the floor line's left end, clear of every falling outline and of the robot's hop.)
