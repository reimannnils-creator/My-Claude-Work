# Fixes found by builder D (shots 030, 032-037, scene 5 "The model family", first half)

All "before" files run from `fixes/` (same `../lib` paths). Stills: `D-NNN-before.png` / `D-NNN-after.png` (full size, frame given below).
The shots are generated from a few shared snippets (the Haiku cloud, Sonnet's cards, Opus's listing) into one standalone
file each, so the "before" files were rebuilt from the finished shot by putting back exactly the lines listed under
"lines changed" (the earlier states had been overwritten while the shots were still being written); everything else in a
before-file is identical to the final shot.

---

## D-037 — the last frame of the scene is not an empty stage: the robot's side pokes in from the right

- **Shot / frame:** 037, local frame 299 (also 292-298). `fixes/D-037-before.html`, `D-037-before.png`, `D-037-after.png`.
- **What was wrong:** the last frame of 037 must be a plain `#0d0d0d` stage (handoff to scene 6 / shot 038). A 38 px wide orange slice of the robot (with its glow) is still visible at the right edge, at y 583-858.
- **Cause:** the exit hop is written relative to the robot's anchor (`--bx: 520`): `x: 1500` lands him at x = 2020. The robot is 276 px wide at that point (the slow dolly has grown him from 260), so his body spans 1882-2158 and the left 38 px are inside the 1920 px frame. I had only checked that he "leaves", not where he comes to rest.
- **Line changed (shots/037.html, the `Shot.hops` list of the robot):**

  before
  ```js
  { f: END - 2, x: 1500, dur: 30, h: 110, sq: 0.2, gain: 0.7, pitch: 0.7 },
  ```
  after
  ```js
  { f: END - 2, x: 1850, dur: 30, h: 110, sq: 0.2, gain: 0.7, pitch: 0.7 },
  ```
  (landing at x = 2370: body from 2232, 312 px clear of the frame; the last frame is now 0 non-background pixels, checked with a pixel count.)

---

## D-035a — the "capable" ring grows over the subtitle band

- **Shot / frame:** 035, local frame 124 (the ring is visible from f 114 to 138). `fixes/D-035a-before.html`, `D-035a-before.png`, `D-035a-after.png`.
- **What was wrong:** the thin orange ring that pulses out of the robot on the word "capable" grows until it is 620 px across. It is centred on his body (y 750), so its lower arc reaches y 1060: it cuts straight through the subtitle line (y > 950 is reserved for subtitles).
- **Cause:** the final scale of the ring (`2.6`) was picked by eye on a still of an early frame; the ring is 240 px wide, so 2.6 means a radius of 312 px around a centre that is only 200 px above the band.
- **Line changed (shots/035.html):**

  before
  ```js
  Shot.kf('#ring', 'scale', [[0, 0.5], [112, 0.5], [138, 2.6, 'outCubic']]);
  ```
  after
  ```js
  Shot.kf('#ring', 'scale', [[0, 0.5], [112, 0.5], [138, 1.5, 'outCubic']]);
  ```
  (largest ring: radius 180, lowest point y 930.)

---

## D-035b — the arrow head is half hidden behind the result card

- **Shot / frame:** 035, local frame 359 (from f 344 on; the same element is in the finished state in shot 036, frame 0-14, where the fix applies as well). `fixes/D-035b-before.html`, `D-035b-before.png`, `D-035b-after.png`.
- **What was wrong:** the arrow that runs from the task card to the result table ends in a small chevron. Its lower half is covered by the table card, so it read as a stray "x" on the card's top edge instead of an arrow head pointing at the card.
- **Cause:** the head is a 14 px square with only its right and bottom border, rotated 45 degrees; the visible chevron is centred on the box, 14 px high, and was placed at `top: 530px`, i.e. across y 530-544, while the card below starts at y 540 and is drawn later (on top).
- **Line changed (the shared builder `buildTaskResult`, as it appears in shots/035.html and shots/036.html):**

  before
  ```js
  o.ah = mk('', 'left:1172px; top:530px', stage); o.ah.id = 'ah';
  ```
  after
  ```js
  o.ah = mk('', 'left:1172px; top:521px', stage); o.ah.id = 'ah';
  ```

---

## D-034 — the send button of the mail card is drawn with an arrow in it (class name clash with lib/ui.css)

- **Shot / frame:** 034, local frame 259 (visible from f 140 on, and in all of shot 035). `fixes/D-034-before.html`, `D-034-before.png`, `D-034-after.png`.
- **What was wrong:** the small outlined "send" pill at the bottom of the e-mail card (an orange outline with one orange bar inside) showed a white diagonal stroke through it, like a pencil.
- **Cause:** I called the element `.send`. `lib/ui.css` (loaded for the model pill) already defines a `.send` (the chat send button, a rounded square with an up arrow) with `::before` (the arrow shaft) and `::after` (the arrow head: a rotated corner made of two 3 px borders). My rule `.card .send::after { ... }` replaced the box and the colour of the `::after`, but it did not (and could not) cancel the rest of ui.css: `border-left/top: 3px solid var(--fg)`, `transform: rotate(45deg)`, `margin-left`, and the whole `::before` shaft. Result: my orange bar plus a white arrow head and shaft on top.
- **Lines changed (Sonnet's card styles and builder, as they appear in shots/034.html and shots/035.html):**

  before
  ```css
  .card .send { width: 96px; height: 38px; border: 2px solid #ff7a1a; border-radius: 19px; }
  .card .send::after { content: ""; position: absolute; left: 26px; top: 14px; width: 40px; height: 6px; border-radius: 3px; background: #ff7a1a; }
  ```
  ```js
  mk('send', 'left:216px;top:372px', mail);
  ```
  after
  ```css
  .card .sendbtn { width: 96px; height: 38px; border: 2px solid #ff7a1a; border-radius: 19px; }
  .card .sendbtn::after { content: ""; position: absolute; left: 26px; top: 14px; width: 40px; height: 6px; border-radius: 3px; background: #ff7a1a; }
  ```
  ```js
  mk('sendbtn', 'left:216px;top:372px', mail);
  ```
  (Lesson for the other scenes that load ui.css: any new class name must be checked against `grep -n "^\." lib/ui.css`; the names `.send`, `.pill`, `.menu`, `.row`, `.chip`, `.toggle`, `.bubble`, `.ln`, `.lit`, `.faint`, `.win`, `.phone`, `.tablet` are taken.)
