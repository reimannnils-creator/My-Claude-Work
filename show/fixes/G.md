# Fixes found by builder G (shots 058-067, scene 8 "Claude Code")

All "before" files run from `fixes/` (same `../lib` paths). Stills: `G-NNN-before.png` / `G-NNN-after.png` (full size, frame given below).

---

## G-063 — routes lit before the card has travelled them

- **Shot / frame:** 063, local frame 40 (and every frame up to the start of the legs, f 78 / 124 / 150 / 192). `fixes/G-063-before.html`, `G-063-before.png`, `G-063-after.png`.
- **What was wrong:** the two routes that run right-to-left (web to desktop, "claude --teleport") and bottom-to-top (desktop to terminal, "/desktop") were drawn in orange, as if the card had already been along them, from the very first frame. Only the route the card was on should be orange.
- **Cause:** the lit part of a route was computed from the card's absolute position, as `clamp((route end - card x) / route length)`. The card starts at the terminal (far left, top), so for a route that runs right-to-left the card is already beyond the route's starting end, the fraction comes out above 1, `clamp` turns it into 1, and the whole route is revealed. The formula is only meaningful while the card is travelling that route.
- **Lines changed (shots/063.html, in the `Clock.on` callback):**

  before
  ```js
  ROUTES.forEach((r) => {
    const cx = q.x, cy = q.y;
    let rev;
    if (r.h) rev = r.dir > 0 ? clamp((cx - r.x) / r.len) : clamp((r.x + r.len - cx) / r.len);
    else rev = r.dir > 0 ? clamp((cy - r.y) / r.len) : clamp((r.y + r.len - cy) / r.len);
  ```
  after
  ```js
  ROUTES.forEach((r, i) => {
    const cx = q.x, cy = q.y;
    let rev;
    if (f <= LEGS[i].a) rev = 0;                       // not travelled yet
    else if (f >= LEGS[i].b) rev = 1;                  // travelled
    else if (r.h) rev = r.dir > 0 ? clamp((cx - r.x) / r.len) : clamp((r.x + r.len - cx) / r.len);
    else rev = r.dir > 0 ? clamp((cy - r.y) / r.len) : clamp((r.y + r.len - cy) / r.len);
  ```

---

## G-060 — the `>` prompt glyph in the input boxes sits too low

- **Shot / frame:** 060, local frame 135 (visible in all three input boxes: desktop, web, phone). `fixes/G-060-before.html`, `G-060-before.png`, `G-060-after.png`.
- **What was wrong:** the orange `>` of the prompt sat about 17 px below the vertical centre of the input box, so it did not line up with the robot-cursor next to it (the cursor is centred, the arrow hangs at the bottom edge).
- **Cause:** `lib/theme.css` gives `.stage b` (like span, i, em) `position: relative`. The rule `.inbox b { top: 50%; margin-top: -18px; }` was written for an absolutely positioned glyph. On a relatively positioned inline element `top: 50%` is only a visual nudge of the glyph that is already in the text flow at the top of the box (33 px down), and `margin-top` has no effect on an inline box, so the intended -18 px centring never happened.
- **Line changed (shots/060.html, `<style>`):**

  before `.inbox b { left: 16px; top: 50%; margin-top: -18px; font-size: 28px; line-height: 34px; color: var(--acc); font-weight: normal; }`

  after `.inbox b { position: absolute; left: 16px; top: 50%; margin-top: -18px; font-size: 28px; line-height: 34px; color: var(--acc); font-weight: normal; }`

---

## G-061 — first frame of the shot is not an empty stage (and the file label never leaves)

- **Shot / frame:** 061, local frame 0 (and the last frame 359 for the label). `fixes/G-061-before.html`, `G-061-before.png`, `G-061-after.png`.
- **What was wrong:** shot 060 ends on an empty #0d0d0d stage, but 061 started with the bottom of the robot's body and the label "shots/061.html" already on screen; the label also stayed in the last frame, where 062 starts empty.
- **Cause:** (a) the drop-in starts at `--y: -480`; the robot's ground point is at y 600, so his body (240 px tall, feet 18 px) hangs from y -138 to 102 and is still partly on stage at f 0. (b) The `.live-file` label had no opacity animation, unlike the live line next to it (the library fades only the `<code>` line, in shot 031 the label legitimately stays).
- **Lines changed (shots/061.html):**

  before `Shot.hops(b, { x: 0, y: -480 }, [`

  after `Shot.hops(b, { x: 0, y: -760 }, [`

  before: (nothing)

  after `Shot.kf('#file', 'opacity', [[0, 0], [16, 0], [22, 1, 'outCubic'], [328, 1], [354, 0, 'inOutSine']]);`

---

## G-062a — the result line is typed on top of the closing list

- **Shot / frame:** 062, local frame 148. `fixes/G-062-before.html`, `G-062-before.png`, `G-062-after.png`.
- **What was wrong:** "Set model to Opus 5.5" starts to type at the very place where the first row of the model list is, while the list is still 40 % visible ("Set" over "Haiku 4.5").
- **Cause:** timing constants. The list fades out between `PICK + 6` and `PICK + 16` (frames 142-152) but the result line starts at `RES0 = 146`.
- **Lines changed (shots/062.html):**

  before `const SEL = [100, 112, 124];` `const PICK = 136;` `const RES0 = 146;` and the menu key `[PICK + 6, 1], [PICK + 16, 0, 'inOutSine']`

  after `const SEL = [98, 110, 122];` `const PICK = 132;` `const RES0 = 148;` and `[PICK + 6, 1], [PICK + 14, 0, 'inOutSine']` (list gone at 146, text starts at 148)

## G-062b — the window is still faintly visible in the last frame

- **Shot / frame:** 062, local frame 199 (last frame, 063 starts on an empty stage). `fixes/G-062-before.html`, `G-062b-before.png`, `G-062b-after.png`.
- **What was wrong:** the terminal fill is at about 5 % opacity in the last frame (a very faint rectangle instead of #0d0d0d).
- **Cause:** the fade-out key sits one frame after the end of the shot: `[EXIT + 22, 0]` with `EXIT = 178` is frame 200, but the last frame is 199.
- **Lines changed (shots/062.html):**

  before `const EXIT = 178;` `[EXIT + 4, 1], [EXIT + 22, 0, 'inOutSine']]` and `[EXIT + 4, 0], [199, 1, 'inOutCubic']]`

  after `const EXIT = 176;` `[EXIT + 4, 1], [196, 0, 'inOutSine']]` plus `Shot.kf(sv, 'opacity', [[0, 1], [196, 1], [197, 0]]);` and `[EXIT + 4, 0], [197, 1, 'inOutCubic']]` (the extra `sv` key also hides the round cap that an un-drawn dashed outline can leave behind)
