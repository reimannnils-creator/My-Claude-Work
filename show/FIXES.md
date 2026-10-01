# Fixes — real bugs found by looking at our own frames

Every entry was found in review (stills at 0 / 25 / 50 / 75 / 100 %, determinism checks, test renders, `tools/lint.js`)
and fixed. The builder agents logged theirs in `fixes/A.md` … `fixes/I.md` (before/after files and stills next to them;
the "before" files still run: `fixes/E-071-before.html?f=56`). Where a builder fixed a bug in place before saving the old
file, the before file was rebuilt from the finished shot by putting the faulty lines back; the logs say so.

## The bug that is told in scene 12: E-071 — the number moves, the eyes do not

- **Found:** test render of shot 071 (scene 9, the live line `column-gap:24px;`), local frame 56 (and every frame from 34 on).
  `fixes/E-071-before.html` is the file as it was before the fix (not rebuilt), `fixes/E-071-before.png` / `E-071-after.png`.
- **What was wrong:** the line says 24, the slider handle says 24, but the robot's eyes stay 77 px apart. The one rule the film
  is built on — the number on screen is the value the robot is drawn with — was broken.
- **Cause:** `LiveCode.mount` writes `--cg` on the rig element (`#rig`, it contains the robot and the slider) and every child
  reads it by inheritance (`--cg` is registered with `inherits: true`). But the robot's own CSS rule also declared `--cg: 77`,
  and an element's own declaration always beats the inherited value. Verified in the page: `getComputedStyle(rig)['--cg']` was
  `24`, `getComputedStyle(robot)['--cg']` was `77`.
- **Fix (one declaration deleted, shots/071.html):**
  ```css
  /* before */ #b { --size: 300; --bx: 1400; --by: 800; --cg: 77; }
  /* after  */ #b { --size: 300; --bx: 1400; --by: 800; }
  ```
- **In the film:** shots 094 (the real frame, marked red), 095 (the live line `#b { --cg: 77; }` — the declaration the fix removes,
  trimmed to 16 characters so that it fits the 10-20 character rule — replayed with the very same mechanism: the number
  moves, the eyes do not; the line is struck out, the eyes follow; red turns green) and 096 (before and after, both real
  pages, and the real diff).

## Bugs of the lead (foundation, reference shots, scene 12)

### L1 — the robot had one foot (lib/robot.css, found in the first still of shot 031)
- **Cause:** the feet were selected with `.bk-foot:nth-of-type(1)` / `(2)`, but `nth-of-type` counts siblings of the same *tag*
  (all parts are `div`s), so neither selector matched and both feet sat at the same default position.
- **Fix:** explicit classes: `.robot .bk-foot.fl { left: 21%; }` / `.robot .bk-foot.fr { right: 21%; }` (robot.js builds `bk-foot fl` and `bk-foot fr`).

### L2 — "Offsets must be monotonically non-decreasing" in shot 031 (found in the first run, page error printed by tools/stills.js)
- **Cause:** every hop envelope of the squash-and-stretch keys ended at `h + 26` but the next hop's anticipation started at
  `h' - 8` = `h + 22` (hops are 30 frames apart), so the keys went backwards in time; the browser throws and *every later
  animation of the shot silently never started* (labels, ledge lighting, glow).
- **Fix:** `[h + 26, 1, 'outBack']` → `[h + 22, 1, 'outBack']` and the anticipation `h - 8` → `h - 6`
  (later made general: `Shot.hops` shortens the anticipation when hops follow each other closely).

### L3 — shot 091 never started: a miniature page that does not exist never reports "ready" (lib/shot.js)
- **Cause:** `Shot.iframe` waits for every miniature's `shotReady` message; the miniatures of shots that were not written yet
  (404 page) never send one, so the clock never started and the recorder waited for 180 s.
- **Fix:** `fr.addEventListener('load', () => setTimeout(() => { if (pending.delete(fr) && !pending.size && resolveFrames) resolveFrames(); }, 4000));`

### L4 — the playhead of shot 092 was hidden behind the robot
- **Found:** still of 092 frame 100: the orange playhead line stood exactly where the robot stood and was painted over by him.
- **Fix:** the playhead became a small orange triangle under the track (`#head { top: 712px; border-bottom: 18px solid var(--acc); … }`).

### L5 — window titles and URL bars were 18 px (lib/theme.css, lib/ui.css, found by tools/lint.js)
- **Fix:** `.term .bar .title`, `.browser .url`, `.win > .bar .title`: `font-size: 18px` → `20px` (nothing on screen under 20 px).

## Bugs found by the builders

Summary of every entry in `fixes/A.md` … `fixes/I.md` (title only; each has shot, frame, cause and the changed lines):

**Builder A** (`fixes/A.md`)
- 1. Shot 003, frame 239 (= the cut to 004): the word "Claude" jumps by about 1 px
- 2. Shot 005, frame 100: the eyes of the robot icon in the diagram are missing
- 3. Shot 007, frame 0 (= the cut from 006): the right half of the map is already filled in
- 4. Shots 007 and 008, frames 74-80 (007) and 46-50 (008): the robot's head leaves the picture
- 5. Shot 012, frames 118-150: the robot stands on the border of the phone instead of in its screen
- 6. Shot 099, frame 140: the robot flies through the line of code
- Observation (not logged as a fix, could not be reproduced afterwards)

**Builder B** (`fixes/B.md`)
- B-014 — frame 0 is not 013's last frame (a tab shape floats in the page)
- B-015 — last frame is not an empty stage with the robot (laptops still on screen)
- B-015b — the dashed beta outline strikes through the typed label and the "beta" tag
- B-016 — the Android phone is still visible on the last frame
- B-019 — the robot's body covers the end of the live code line
- B-020 — devices still partly on screen on the last frame
- B-021 — frame 0 is not empty (bottom edge of the "projects" shelf at the top of the frame)

**Builder C** (`fixes/C.md`)
- C-054 — the thought bubble is invisible: 053's last frame is not 054's first frame
- C-053 — the Thinking card never leaves the menu ("Invalid keyframe value" warnings)
- C-057 — the chips are grey on the first frame (056 ends with orange chips)
- C-026 — frame 0 is not 025's last frame (an orange line in the menu and a file name over the chat)
- C-027 — the caption words never slide in (only fade)
- C-024b — the effort dots are vertical lines and the Model chip sits on the word "Model"
- C-024 — the folding menu is not the same frame when played through and when opened directly (determinism)
- C-023 — one pixel pattern of the send button's arrow depends on how the frame is reached (determinism)

**Builder D** (`fixes/D.md`)
- D-037 — the last frame of the scene is not an empty stage: the robot's side pokes in from the right
- D-035a — the "capable" ring grows over the subtitle band
- D-035b — the arrow head is half hidden behind the result card
- D-034 — the send button of the mail card is drawn with an arrow in it (class name clash with lib/ui.css)

**Builder E** (`fixes/E.md`)
- E-071 — the live number changes, the robot's eyes do not (number != picture)
- E-072 — the design glides into the terminal and disappears behind it
- E-073 — a sliver of the next window is visible on the very first frame
- E-042 — the dropping model outline cuts through the heading

**Builder F** (`fixes/F.md`)
- F-050 — the slider handle is on the empty stage on the very first frame
- F-049 — the robot looks left on the last frame, then forward on the first frame of the next shot
- F-048 — the gauges and the check boxes do not move with the dial
- F-048b — the "check marks" are vertical bars
- F-047 — a hard-edged rectangle appears around the robot at Max
- F-045 — a detent lights up before the pointer exists
- F-044b — the pointer that does the clicking is invisible
- F-044 — frame 199 is not the same picture when the shot is played as when it is opened directly
- F-052 — the last frame of the scene is not an empty stage

**Builder G** (`fixes/G.md`)
- G-063 — routes lit before the card has travelled them
- G-060 — the `>` prompt glyph in the input boxes sits too low
- G-061 — first frame of the shot is not an empty stage (and the file label never leaves)
- G-062a — the result line is typed on top of the closing list
- G-062b — the window is still faintly visible in the last frame

**Builder H** (`fixes/H.md`)
- 1. Shot 078, local frame 54 (also 50-60): title text of the sliding windows differs between "played through" and "opened directly"
- 2. Shot 076, local frame 199 (from 186 on): the orange line stays on the stage after the timeline has faded
- 3. Shot 079, local frame 0: a sliver of the lid is visible on the first frame
- Checked and not a bug

**Builder I** (`fixes/I.md`)
- 1. Shot 083, frames 0-79 (the empty stage): the MODEL and EFFORT slots are visible before they draw themselves
- 2. Shot 083, frame 133: the slot labels sit at the left edge of their slot instead of in the middle
- 3. Shot 083, frame 199: the four progress dots are thin vertical slivers
- Not kept as a before file (the page did not run)
