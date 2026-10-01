# Fixes by builder B (shots 013-022, scene 3 "The chat app")

All "before" files are the finished shot with ONLY that one defect put back. They play from `fixes/` (same `../lib`
paths). PNGs are 1920x1080 stills made with the same renderer as `tools/stills.js` (`?rec`, `__setFrame(f)`).
The shots are generated from `scratchpad/b/src/NNN.html` + a shared kit (the chat-app markup, `K.*` helpers); the
lines below are the lines of the generated `shots/NNN.html`.

---

## B-014 — frame 0 is not 013's last frame (a tab shape floats in the page)

- Shot 014, local frame 0 (F2981); also frames 1-23.
- Wrong: the first frame of 014 must equal the last frame of 013 (the finished chat window). It showed an extra
  tab outline (a rounded rectangle with a small dot and a bar) hovering just under the title bar, on top of the
  sidebar bars.
- Cause: the browser tab `#tab` is a child of `#bar` and is parked 40 px lower (`translate: 0 40px`) until it
  rises into the tab strip at frame 24-40. `.win > .bar` (lib/ui.css) has no `overflow: hidden`, so the parked tab was
  painted below the bar, over the window content.
- Change (CSS of shots/014.html), one line added before `#tab`:
  - before: `  #tab { left: 104px; top: 8px; width: 250px; ...`
  - after:  `  #bar { overflow: hidden; }` + `  #tab { left: 104px; top: 8px; width: 250px; ...`
- Files: `fixes/B-014-before.html`, `fixes/B-014-before.png`, `fixes/B-014-after.png`.
- Check: pixel diff of 013 f179 against 014 f0 now only shows antialiasing and the one-frame antenna sway.

## B-015 — last frame is not an empty stage with the robot (laptops still on screen)

- Shot 015, local frame 259 (F3480).
- Wrong: at the end the three laptops are supposed to have sunk out of the picture, leaving only the robot
  (016 starts from that). The laptops' lower halves, the dashed "beta" outline and the beta tag were still visible at
  the bottom of the frame.
- Cause: the sink distance was 330 px, but the lids start at y 560 (bases at 830), so even after the full move they
  were still at y 890-1160, inside the 1080 px stage. The beta outline/tag had the same short move.
- Changes (shots/015.html):
  - before: `const s = 212 + (2 - i) * 7;`
    after:  `const s = 200 + (2 - i) * 6;`
  - before: `Shot.kf(o.lid, 'translate', [[0, '0px 0px'], [s, '0px 0px'], [s + 30, '0px 330px', 'inCubic']]);`
    after:  `Shot.kf(o.lid, 'translate', [[0, '0px 0px'], [s, '0px 0px'], [s + 32, '0px 560px', 'inCubic']]);`
  - before: `Shot.kf(o.base, 'translate', [[0, '0px 0px'], [s, '0px 0px'], [s + 30, '0px 330px', 'inCubic']]);`
    after:  `Shot.kf(o.base, 'translate', [[0, '0px 0px'], [s, '0px 0px'], [s + 32, '0px 560px', 'inCubic']]);`
  - before: `Shot.kf('#beta', 'translate', [[0, '0px 0px'], [212, '0px 0px'], [242, '0px 330px', 'inCubic']]);`
    after:  `Shot.kf('#beta', 'translate', [[0, '0px 0px'], [200, '0px 0px'], [232, '0px 640px', 'inCubic']]);`
  - before: `Shot.kf('#betatag', 'translate', [[0, '0px 0px'], [212, '0px 0px'], [242, '0px 330px', 'inCubic']]);`
    after:  `Shot.kf('#betatag', 'translate', [[0, '0px 0px'], [200, '0px 0px'], [232, '0px 640px', 'inCubic']]);`
  - before: `const out = 206 + (2 - i) * 4;` after: `const out = 190 + (2 - i) * 4;` (labels leave before the laptops sink)
  - before: `Shot.kf('#table', 'opacity', [[0, 1], [226, 1], [250, 0, 'inOutSine']]);`
    after:  `Shot.kf('#table', 'opacity', [[0, 1], [214, 1], [244, 0, 'inOutSine']]);`
- Files: `fixes/B-015-before.html`, `fixes/B-015-before.png`, `fixes/B-015-after.png`.

## B-015b — the dashed beta outline strikes through the typed label and the "beta" tag

- Shot 015, local frames 150-205 (checked at 160).
- Wrong: the dashed outline around the Linux laptop ended at y 882, i.e. right through the label
  "Linux (beta): Ubuntu, Debian" (y 866-897); the "beta" tag sat on the dashed top line with a transparent
  background (the dashes ran through its letters) and touched the robot standing on the lid.
- Cause: the outline was sized to the laptop only (not to the label below it); the tag had no fill and was placed
  8 px from the robot.
- Changes (CSS of shots/015.html):
  - before: `#beta { left: 1288px; top: 536px; width: 464px; height: 346px; ...`
    after:  `#beta { left: 1288px; top: 530px; width: 464px; height: 388px; ...`
  - before: `#betatag { left: 1596px; top: 508px; }`
    after:  `#betatag { left: 1644px; top: 510px; background: var(--bg); }`
- Files: `fixes/B-015b-before.html`, `fixes/B-015b-before.png`, `fixes/B-015b-after.png`.

## B-016 — the Android phone is still visible on the last frame

- Shot 016, local frame 199 (F3680).
- Wrong: the Android phone and its tag should have sunk out of the picture (017 starts with one phone and the robot
  only); the top of that phone (orange outline, y 910-1080) was still on screen.
- Cause: the sink moved the phone 760 px, its top starts at y 150, so it ended at y 910, inside the stage.
- Changes (shots/016.html):
  - before: `Shot.kf(P[1].w, 'translate', [[0, '0px 0px'], [146, '0px 0px'], [182, '0px 760px', 'inCubic']]);`
    after:  `Shot.kf(P[1].w, 'translate', [[0, '0px 0px'], [146, '0px 0px'], [182, '0px 960px', 'inCubic']]);`
  - before: `Shot.kf(P[1].tag, 'translate', [[0, '0px 0px'], [146, '0px 0px'], [182, '0px 760px', 'inCubic']]);`
    after:  `Shot.kf(P[1].tag, 'translate', [[0, '0px 0px'], [146, '0px 0px'], [182, '0px 960px', 'inCubic']]);`
- Files: `fixes/B-016-before.html`, `fixes/B-016-before.png`, `fixes/B-016-after.png`.

## B-019 — the robot's body covers the end of the live code line

- Shot 019, local frames 88-96 (checked at 92), during the boarding hop.
- Wrong: on his way up to the card the robot's body passed in front of the last characters of the live line
  (`...px 0;` is hidden behind his left edge); the line must stay fully visible.
- Cause: the hop started at x 760 (the line is 72 px high and ends at x ~800 while the number is 0) and rises faster
  (outCubic in y) than it moves sideways (inOutSine in x), so the body crossed the text band at x 700-830.
- Changes (shots/019.html):
  - before: `#file { left: 120px; top: 288px; }` / `#code { top: 330px; }`
    after:  `#file { left: 120px; top: 262px; }` / `#code { top: 304px; font-size: 68px; }`
  - before: `Shot.kf(b, '--size', [[0, 200], [80, 200], [106, 240, 'outBack']]);`
    after:  `Shot.kf(b, '--size', [[0, 200], [84, 200], [110, 240, 'outBack']]);`
  - before: `{ f: 80, x: 300, y: -285, dur: 28, h: 110 },` then `{ f: 119, x: 300, y: -285, dur: 14, h: 30, sq: 0.12 },`
    after:  `{ f: 62, x: 150, y: 0, dur: 14, h: 20, sq: 0.12 },` (a step towards the card first, so his left edge is
            right of the text), `{ f: 86, x: 300, y: -285, dur: 26, h: 90 },`, `{ f: 122, x: 300, y: -285, dur: 14, h: 30, sq: 0.12 },`
  - measured with the DOM boxes of the robot body/antenna against the code line: smallest gap before -142 px
    (overlap), after +36 px.
- Files: `fixes/B-019-before.html`, `fixes/B-019-before.png`, `fixes/B-019-after.png`.

## B-020 — devices still partly on screen on the last frame

- Shot 020, local frame 239 (F4760).
- Wrong: the last frame of scene-3 shot 020 must be an empty stage (021 starts empty); the top of the tablet (bottom
  edge of the frame) and the left edge of the laptop (right edge) were still visible.
- Cause: the exit moves were too short: tablet 520 px down (its top starts at y 430, so it stopped at 950), laptop and
  base 620 px to the right (the lid starts at x 1160, so it stopped at 1780).
- Changes (shots/020.html):
  - before: `Shot.kf(DEV[1].el, 'translate', [[0, '0px 0px'], [210, '0px 0px'], [238, '0px 520px', 'inCubic']]);`
    after:  `Shot.kf(DEV[1].el, 'translate', [[0, '0px 0px'], [206, '0px 0px'], [236, '0px 690px', 'inCubic']]);`
  - before: `Shot.kf(DEV[2].el, 'translate', [[0, '0px 0px'], [206, '0px 0px'], [236, '620px 0px', 'inCubic']]);`
    after:  `Shot.kf(DEV[2].el, 'translate', [[0, '0px 0px'], [206, '0px 0px'], [236, '800px 0px', 'inCubic']]);`
  - before: `Shot.kf('#base', 'translate', [[0, '0px 0px'], [206, '0px 0px'], [236, '620px 0px', 'inCubic']]);`
    after:  `Shot.kf('#base', 'translate', [[0, '0px 0px'], [206, '0px 0px'], [236, '800px 0px', 'inCubic']]);`
- Check: `after` frame 239 has no pixel different from #0d0d0d.
- Files: `fixes/B-020-before.html`, `fixes/B-020-before.png`, `fixes/B-020-after.png`.

## B-021 — frame 0 is not empty (bottom edge of the "projects" shelf at the top of the frame)

- Shot 021, local frame 0 (F4761); also visible again on the last frames.
- Wrong: scene 3 shot 021 must start on an empty #0d0d0d stage (it follows 020's empty last frame). A thin rounded
  outline (the bottom edge of the shelf panel) hung into the frame at the top, x 560-1360, y 0-20.
- Cause: the shelf is parked above the stage with `translate: 0 -320px`, but it is 160 px high and sits at y 180, so its
  bottom is at 180 + 160 - 320 = 20.
- Change (shots/021.html), all three values of the same line:
  - before: `Shot.kf(pp, 'translate', [[0, '0px -320px'], [96, '0px -320px'], [120, '0px 0px', 'outCubic'], [200, '0px 0px'], [226, '0px -320px', 'inCubic']]);`
  - after:  `Shot.kf(pp, 'translate', [[0, '0px -430px'], [96, '0px -430px'], [120, '0px 0px', 'outCubic'], [200, '0px 0px'], [226, '0px -430px', 'inCubic']]);`
- Check: `after` frame 0 has no pixel different from #0d0d0d.
- Files: `fixes/B-021-before.html`, `fixes/B-021-before.png`, `fixes/B-021-after.png`.
