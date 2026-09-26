# Fixes — builder C (shots 040–058, scenes 7–9)

Real bugs found in the review loop (stills and cut comparisons), with before/after.
Clearest first.

## C1 — 052, f93–95: Blink is squashed flat while floating in mid-air

- **Shot / frame:** 052 "Bounces", every landing; clearest at f93–95 (F9114–9116),
  just after the third landing.
- **What was wrong:** the landing squash is meant to press him into the floor. In
  the still he is a wide, flat block hovering ~45 px *above* the floor, with the
  ripple of the landing already running underneath him.
- **Cause:** each bounce started at the exact frame the previous one ended
  (`landing frame = take-off frame`): the bounce had **zero frames of ground
  contact**. The squash was timed after the landing (9 frames), so all of it
  played while he was already rising into the next hop.
- **Fix (shots/052.html):** every landing spends `DW = 3` frames on the floor, and
  the squash happens only there:
  - `f0 += T; x0 += vx * T;` → `f0 += T + DW; x0 += vx * T;`
  - `if (last && !s.air || (last && f - last.f < 9)) {` → `if (last && !s.air) {`
    (squash length `DW`, a slower 10-frame settle after the last landing)
  - (to fit the extra contact frames: first air time 32 → 30 frames, stop at air time < 8)
- **Files:** `fixes/C-052-before.html`, `fixes/C-052-before.png` (f93, squashed in
  the air), `fixes/C-052-after.png` (f92, squashed on the floor),
  `fixes/C-052-compare.png` (both, cropped side by side).

## C2 — 044, f159: a second Blink is left at the bottom edge of the frame

- **Shot / frame:** 044 "Five curves", last frame f159 (F7820) — the handoff to 045.
- **What was wrong:** after the race the five Blinks should merge into the "back"
  racer, who becomes the single Blink of 045. The last frame showed a second,
  small Blink cut off at the bottom edge (y ≈ 1060).
- **Cause:** the four copies fade out with `--op`, but the *original* Blink (the
  lane-4 racer) had a single keyframe: `[[0, 1]]`. One key means "this value for
  the whole shot" — it never faded. It still followed the merge down to lane 5,
  and when the camera tilted back to the side view its top-view position slid to
  the bottom edge of the frame.
- **Fix (shots/044.html):**
  - `Shot.kf(el, '--op', i === 3 ? [[0, 1]] : last ? …` →
    `Shot.kf(el, '--op', last ? [[6, 0], [12, 1, 'inOutSine']] : i === 3 ? [[0, 1], [128, 1], [138, 0, 'inOutSine']] : …`
  - the merge was also moved before the tilt (copies reach "back" f124–136, gone by
    f138; tilt f134–158), so no fading copy drifts below the floor any more.
  - same review: the dashed start/finish lines were drawn *over* the racers (they
    came after `#world` in the DOM); they now live inside `#world` under the racers.
- **Files:** `fixes/C-044-before.html`, `fixes/C-044-before.png` (contact sheet,
  f159 panel: the stray Blink at the bottom edge; the finish line crossing the
  ease-out racer was seen at f100),
  `fixes/C-044-after.png`.

## C3 — 056, f0–95: the "brightest" ring is 2.2× too big from the first frame

- **Shot / frame:** 056 "43", f0 (F9761), i.e. at the cut 055 → 056.
- **What was wrong:** the orange ring around the brightest star should be 36 px
  (as at the end of 055) and only pop from 2.2× to 1× when it finds the new
  brightest star at f96. It was 2.2× from f0: the ring jumped at the cut
  (2391 px different between 055's last and 056's first frame).
- **Cause:** `Shot.kf(ring, 'scale', [[96, '2.2'], [106, '1', 'outCubic']]);` —
  before the first key, the first key's value holds. The animation's "start" was
  at f96, but its value 2.2 applied from f0.
- **Fix (shots/056.html; 057 was written with the corrected form):**
  `Shot.kf(ring, 'scale', [[96, '2.2'], [106, '1', 'outCubic']]);` →
  `Shot.kf(ring, 'scale', [[95, '1'], [96, '2.2', 'linear'], [106, '1', 'outCubic']]);`
- **Files:** `fixes/C-056-before.html`, `fixes/C-056-before.png` (f0, crop around
  the ring), `fixes/C-056-after.png`. After: the cut differs only in the file label
  (`shots/055.html` → `shots/056.html`, by design).

## C4 — 046: one bad keyframe list silently stops the rest of the shot

- **Shot / frame:** 046 "Watch this", whole shot; visible at f159 (F8160), the
  handoff to 047.
- **What was wrong:** the stills tool reported a page error
  `Failed to execute 'animate' on 'Element': Offsets must be monotonically non-decreasing.`
  The page still rendered, but every animation defined after that line was missing:
  no crouch, no turn — the last frame showed Blink standing upright, looking at us,
  while 047 starts with him crouched and facing left.
- **Cause:** the squash keys of the two hops overlapped: `sq(f)` spans f…f+24, the
  first hop `sq(60)` ends at 84 but the second `sq(80)` starts at 80 — the key
  frames went 84 → 80 (backwards), `animate()` threw, and the exception aborted
  the rest of the inline script.
- **Fix (shots/046.html):** the second hop starts at f84:
  - `...hop(80, 3217.5, 3555)` → `...hop(84, 3217.5, 3555)`
  - `...sq(60), ...sq(80), [112, 1], …` → `...sq(60), ...sq(84), [116, 1], …`
  - `--y` keys `[86, 0], [92, -64], [98, 0]` → `[90, 0], [96, -64], [102, 0]` (and the sfx)
- **Files:** `fixes/C-046-before.html` (reconstructed from the edit), 
  `fixes/C-046-before.png` (f159: upright, no crouch), `fixes/C-046-after.png`.

## C5 — 048 → 049 (and 041 → 042): Blink "pops" sharp at the cut after a camera push

- **Shot / frame:** 048 "An equation", last frame f179 (F8500) vs 049 f0; the same,
  smaller, at 041 f159 vs 042 f0.
- **What was wrong:** the camera push at the end of 048 scaled a `#world` layer
  2.25× with Blink inside it. His edges came out with a soft darker rim and his eyes
  1–2 px off compared with 049's first frame, where he is drawn natively at
  360 px: 3694 pixels differed at the cut (041 → 042: 930 px, eyes 1 px off).
- **Cause:** Blink is laid out (and his eyes/corners snapped to whole pixels) in the
  layer's own unscaled 160 px grid; the scale then magnifies those half-pixel
  snaps and the anti-aliased edge. Same geometry, different pixels.
- **Fix (shots/048.html, shots/041.html):** Blink is no longer inside the scaled
  layer; the push is applied to his own properties with the same numbers
  (scale `k` about the point (1580, 800)):
  - `b.style.setProperty('--x', VX * t); b.style.setProperty('--y', -y(t));` →
    `b.style.setProperty('--size', 160 * k); b.style.setProperty('--bx', 1580 + k * (X0 - 1580));`
    `b.style.setProperty('--x', k * VX * t); b.style.setProperty('--y', -k * y(t));`
  - 041: `b.style.setProperty('--size', 200 * z); b.style.setProperty('--bx', 380 + z * (1620 - 380)); b.style.setProperty('--x', -DIST * k * z);`
  - After: both cuts are pixel-identical (0 px differ).
- **Files:** `fixes/C-048-before.html`, `fixes/C-048-before.png` (crop: 048 last
  frame left, 049 first frame right), `fixes/C-048-after.png` (same after the fix).

## C6 — 041: Blink leans twice as far as intended

- **Shot / frame:** 041 "Speed up, slow down", f60–100 (fastest part of the glide).
- **What was wrong:** the lean into the motion was meant to peak at 2.5°; at f76 he
  tilted about 5°, which read as stumbling rather than gliding.
- **Cause:** the lean is `-2.5 * v / vmax`, with `vmax` the peak speed of the
  in-out-cubic glide. I used 1.5 as the peak slope of inOutCubic; it is 3
  (p = 4u³ → p′ = 12u² = 3 at u = ½). The speed readout (computed from the real curve)
  showed it: 18.7 px/frame at f80, above the "maximum" of 11.25.
- **Fix (shots/041.html):**
  `const vmax = DIST * 1.5 / (G1 - G0);` → `const vmax = DIST * 3 / (G1 - G0);`
- **Files:** `fixes/C-041-before.html`, `fixes/C-041-before.png` (f76, crop),
  `fixes/C-041-after.png`.

## Smaller continuity fixes (found by comparing last/first frames, no separate files)

- 047 → 048: in 047 the floor line lies over the graph paper, in 048 it was under
  it (vertical grid lines crossed the floor at the cut). Added a floor copy above
  the paper inside 048's world that fades with the paper.
- 053: Blink looked straight up while the first star appeared far up-left; his gaze
  is now computed from the star's position.
- 055–057: the "brightest" label had a fractional `left`, so its text snapped
  half a pixel differently in each shot; positions are rounded now.
- 057 → 058: the 41 chosen stars are drawn on the canvas (exactly as in 057) until
  each starts to fall, then handed to its DOM sample dot (the same `.dot` as 059),
  so both cuts 057 → 058 and 058 → 059 are pixel-identical.
