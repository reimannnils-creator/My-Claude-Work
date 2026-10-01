# Shot guide — how a shot of "Claude, Explained" is written

Every shot is one standalone HTML file `shots/NNN.html` that plays in a normal
browser, and shows exactly one frame as a still with `?f=120`. Shots 001 and
031 are small reference implementations (robot, live code, hops); the shots of
scene 5 (030-042) are the reference scene. Read them first.

## 1. Rules (non-negotiable)

- Everything on screen is HTML/CSS/JS (canvas 2D is fine). No images, no
  video, no external files, no web fonts, no emoji. Font: the system mono font
  (`var(--mono)` = DejaVu Sans Mono). Character width = 0.6021 em.
- Colours: background `#0d0d0d`, text `#d8d8d0` (`--fg`), secondary `--dim`
  `#7c7c76`, structure `--faint` `#2a2a28`, ONE accent `--acc` `#ff7a1a`
  (tints of it are fine: `--acc-dim`, rgba of it). `--err`/`--ok` (muted
  red/green) exist for scene 12 only (bug marker and check mark).
- **No brand logos or marks of any company.** Product and company names appear
  only as plain text in the mono font (VS Code, Slack, Excel, ...). Devices are
  abstract CSS outlines (a rounded rectangle is a tablet; a phone is a tall
  rounded rectangle with a small notch bar; a laptop is a screen outline over a
  thin base). No icons that imitate a logo.
- **No prices, no benchmarks, no performance numbers, no scores anywhere.**
  Dates and version names from the fact sheet are fine (see timeline.json
  ideas for the exact strings).
- All text on screen is English.
- Calm, precise, lots of negative space. Motion is always eased (use the
  easing names below). Linear only when intentional (counters, clocks) — say so
  in a comment.
- `Math.random` is disabled (it throws). Use `seeded(42)` from lib/seeded.js.
- Never read the wall clock, never use setTimeout/setInterval for animation.
  Time comes only from the clock (lib/clock.js): CSS animations, Web
  Animations (`Shot.kf`) and `Clock.on((f, t) => ...)` callbacks.
- All CSS animations must be declared statically (present at load). Do not
  add/remove animation-name dynamically. Elements created in JS at load time
  are fine. Per frame you may change styles/text directly in `Clock.on`.
- One animation per property per element (a later animation on the same
  property overrides an earlier one even before it starts, because of fill).
  Put several keys in one `Shot.kf` call instead, or nest wrapper elements.
- Keyframe frame numbers must be non-decreasing (the browser throws otherwise).
- Web Animations need camelCase property names (`borderColor`; `Shot.kf`
  converts hyphenated names for you).
- Canvas: call `ctx.reset()` at the start of every frame (`clearRect` leaves
  line cap/dash state behind, so a played-through frame differs from a directly
  opened one).
- **Do not scale a layer that contains the robot** (it blurs him). Move/rotate
  such layers, or scale only the other elements, or animate `--size`.
- Never nest miniature pages inside miniature pages; no shot with ~100 live
  iframes (they render at ~0.3 frames/s). ≤ ~12 `Shot.iframe` per shot.
- The robot is an original character: orange rounded box, visor with two
  pixel eyes, antenna with a glowing tip, two stub feet, no arms. He presses
  things by hopping on or bumping into them. Do not give him arms or a mouth.
- Keep the frame's bottom band (y > 950) free of important content: subtitles
  appear there automatically (lib/subs.js, from timeline.json narration).
  Side margins ≥ 80 px for text. Nothing smaller than ~20 px.
- Every shot has its own visual idea (framing, perspective, composition,
  motion). No two consecutive shots may look the same. Transitions (cut,
  wipe, zoom, match cut via the robot) are animated inside the shots.
- Keep it cheap to render: < ~3000 DOM nodes, no large `filter: blur()` on
  big areas, no huge box-shadows on hundreds of elements. Canvas is fast.
- Scene borders: every scene starts and ends on an empty `#0d0d0d` stage
  (nothing on it), except where the shot idea says otherwise (handoff H1).
  Do not start with content already on screen: build it up.

## 2. Frames and time

- Film: **40 fps, 24000 frames**, film frames F are **1-based** (F1..F24000).
- In a shot, local frame `f` is **0-based**: `f = F - shot.start`.
- 120 BPM: 1 beat = 20 frames = 500 ms, 1 bar = 80 frames = 2 s.
- 1 frame = 25 ms. Prefer `Shot.kf` (keys in frames) over hand-written ms.
  If you write CSS @keyframes, compute ms = frames × 25.
- The frame rate and every frame number come from `timeline.json` (via
  `lib/timeline.js`). Never hard-code 40, 30, 24000 or 25 ms in a shot.
- Time things to the spoken words: `node tools/brief.js N` prints the scene's
  lines with their start frames, `python3 tools/envelope.py voice/lines/n36.wav`
  prints a per-frame loudness strip (one character per 1/40 s) so you can see
  where each word is, and `VOICEDATA.env[id]` (lib/voicedata.js) has the same
  data for use in the page.

## 3. File skeleton

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>0NN</title>
<link rel="stylesheet" href="../lib/theme.css">
<link rel="stylesheet" href="../lib/robot.css">
<style>
  /* Shot 0NN — "Title". One sentence about the visual idea. */
  ...
</style>
</head>
<body>
<div class="stage">
  ...
  <div class="robot idle" id="b" style="--size:360; --bx:1400; --by:720"></div>
</div>
<script src="../lib/timeline.js"></script>
<script src="../lib/seeded.js"></script>
<script src="../lib/ease.js"></script>
<script src="../lib/clock.js"></script>
<script src="../lib/robot.js"></script>
<script src="../lib/livecode.js"></script>   <!-- only if the shot has a live code line -->
<script src="../lib/subs.js"></script>
<script src="../lib/shot.js"></script>
<script>
  Shot.init({ id: NN, sfx: [[12, 'pop'], [40, 'land', { gain: 0.8 }]] });
  const b = document.getElementById('b');
  Shot.kf(b, '--x', [[0, 0], [40, 240, 'inOutCubic']]);
</script>
</body>
</html>
```

Script order matters: timeline → seeded → ease → clock → robot → (livecode)
→ subs → shot → your code. `Shot.init` must be called in the first inline
script. Optional extras (load only if needed, they are big):
`../lib/sources.js` (window.SOURCES: verbatim text of project files, e.g.
`SOURCES['lib/clock.js']`), `../lib/voicedata.js` (window.VOICEDATA),
`../audio/music.js` (window.Music, after ease/seeded/timeline).

## 4. Library API

### theme.css
- `.stage` is the 1920×1080 canvas. **Every element inside is
  `position:absolute` by default** (spans/b/i/em are relative). Give things
  left/top/width/height. Use class `flow` on a container to get normal flow.
- Helpers: `.term` (terminal window: `.bar` with 3 `<i>` dots and `.title`),
  `.browser` (`.bar` with 3 `<i>`, `.url`), `.src` (code listing: `.k`
  bright, `.n` orange), `.acc`, `.dim`, `.fg`, `.scan` (scanline overlay),
  `.live` (the live code line), `.live-file` (small file label).

### The robot (lib/robot.css + lib/robot.js)
Markup: `<div class="robot idle" id="b" style="--size:360; --bx:1400; --by:720"></div>`
(parts are added automatically). `--bx/--by` = the ground point under his
feet on the stage (px); the body is `--size` px wide and tall, the feet hang
.075·size below it, the antenna rises ~.2·size above it. Custom properties
(all registered with @property, all animatable with `Shot.kf` or CSS):

| prop | meaning | rest |
|---|---|---|
| `--x`, `--y` | offset in px (unitless numbers) | 0 |
| `--sx`, `--sy` | squash & stretch (origin: the ground under his feet) | 1 |
| `--rot` | tilt, degrees (origin: the ground under his feet) | 0 |
| `--op` | opacity | 1 |
| `--r` | corner radius in px at 360 px size | 24 |
| `--size` | body edge length px | 360 |
| `--eo` | eye openness (0.08 = closed) | 1 |
| `--lx`, `--ly` | eye direction −1..1 | 0 |
| `--es` | eye scale (1.3 = wide/startled) | 1 |
| `--ant` | antenna tilt, degrees | 0 |
| `--glow` | glow strength (body and antenna tip) | 1 |
| `--cur` | shape: 1 = slim terminal cursor block, 0 = square body | 0 |
| `--antl` `--ft` `--eyes` `--vis` | antenna length / feet / eyes / visor 0..1 (independent, so a shot can stage them; a plain cursor is `--cur:1; --antl:0; --ft:0; --eyes:0; --vis:0`) | 1 |
| `--cb` | cursor blink multiplier on the opacity (1 on / 0 off); class `cursor` animates it with a 1 s period, a shot may also key it itself (`step` ease) | 1 |
| `--cg` | eye gap in px at 360 size, only with class `flexeyes` | 77 |

Classes: `idle` (periodic eye blink, antenna sway and tip pulse — it only
touches `--blink`, `--antsw`, `--tipg`, never the props above), `cursor` (`--cb`
blinks like a terminal cursor with a 1 s period = on 1 beat, off 1 beat; `--op` still works), `ghost` (outline copy), `flexeyes` (eyes laid out by `--cg`).
`Robot.make(parent, {size, bx, by, cls, id})` creates one in code.
`Robot.glyphs(parent, {n, size, seed})` returns a grid of characters filling
his body (for "falls apart into characters").
He can: blink, hop (arc in `--y` + squash `--sy`), tilt, look around, split
into copies (clone with `Robot.make`/`ghost`) and merge, shrink into a terminal
cursor (animate `--cur` to 1 and `--antl`, `--ft`, `--eyes`, `--vis` to 0, `--size` to ~44-80;
played backwards it is the staged wake-up: antenna first, then visor and eyes, then the body grows).

A hop that reads well: anticipation (squash `--sy` .8, 6-8 frames, inQuad),
take-off stretch (`--sy` 1.15), arc in `--y` (`outCubic` up for ~10 frames,
`inQuad` down for ~10 frames at 40 fps), landing squash (`--sy` .82 / `--sx`
1.12, 4 frames, `outCubic`), settle (outBack). Add a `land` sfx on the landing
frame and a `jump` sfx on take-off.

### Shot (lib/shot.js)
- `Shot.init({ id, sfx })` — sets up everything. `sfx` = sound cues:
  `[[localFrame, type, {gain, pitch}]]`. Types (audio/sfx.js): `key` (one
  typed character), `enter`, `jump` (square wave, falling pitch), `land` (low
  sine impulse), `snap` (small click), `pop`, `blip`, `tick`, `whoosh`,
  `shutter`, `error` (buzz), `ok` (chime), `swell`, `thud`, `chirp`.
  Typing of live code lines is added automatically — don't add it. For
  other typing, add one `key` per character.
- `Shot.kf(el|selector, prop, [[f, value, ease], ...])` — one Web Animation
  across the whole shot; keys in local frames; the ease belongs to the segment
  that ENDS at that key. Works for any CSS property incl. registered custom
  properties (`--x`), `opacity`, `translate` ('10px 20px'), `scale`, `color`,
  `clipPath`, ... Before the first key the first value holds, after the last
  key the last value holds.
- `Shot.kfs(el, { prop: keys, ... })`.
- `Shot.F(f)` / `Shot.f(F)` convert local ↔ film frames.
- Register your own animatable numbers with `@property` in the shot's CSS.

### Clock (lib/clock.js)
- `Clock.on((f, t) => {...})` runs every frame after all animations have been
  set to that time (so `getComputedStyle` returns this frame's values).
  `f` = local frame (may be fractional in live playback; use
  `Math.floor(f + 1e-6)` for discrete logic), `t` = ms.
- `Clock.F(f)` film frame. `Clock.frames`, `Clock.mode` ('play'|'still'|'rec').

### Easing (lib/ease.js)
Names: linear, inQuad, outQuad, inOutQuad, inCubic, outCubic, inOutCubic,
inQuart, outQuart, inOutQuart, outQuint, inSine, outSine, inOutSine, inExpo,
outExpo, inOutExpo, inBack, outBack, inOutBack, outElastic, outBounce, step.
`Ease.keys([{f, v, ease}], f)` interpolates in JS, `Ease.prog(x, a, b, ease)`
gives eased 0..1, `Ease.E.name(x)`, `Ease.clamp`, `Ease.lerp`.

### Live code (lib/livecode.js) — the central rule
```html
<div class="live-file" id="file" style="left:120px; top:418px">shots/0NN.html</div>
<code id="code" style="top:500px">translate:640px 0;</code>
```
`LiveCode.mount({ id: 'translate', el: '#code', target: rig, onFrame(values, F, f) {}, readoutExtra(v, F) {} })`
The id refers to `timeline.json` → `livecode`. The text in `<code>` must be
exactly the `line` there (checked). The library types it in (1 char / 2
frames), writes the curve value as the custom property on `target` (the
element that DRAWS the movement, with a registered `@property` in your shot's
CSS, e.g. `--x`), reads it back from `getComputedStyle(target)` and shows
exactly that number in orange (`font-variant-numeric: tabular-nums`). The
robot, the lever, the dial, the card ... are drawn with `var(--x)` etc., so
the number on screen is always the value the thing is drawn with. The
target must be the robot himself or a rig element that contains the robot (a
card he rides, a lever he stands on, a laptop lid, a window row): the robot
must visibly move or change with the value. Never write the value anywhere
else (no second copy of the number in JS).
Default layout: left 120 px, font 72 px, centred vertically around y 536
(`top:500px`); the robot large (≥ 240 px, normally 300-360) on the right. You
may change the vertical position / camera per shot, but the line stays large,
on the left, fully visible, and the robot large on the right. It stays on
screen ≥ 60 frames after typing. `onFrame` gets the live values so other
drawings (graphs, boxes) can use the same value. `LiveCode.value(id, prop, F)`
gives a curve value for any film frame (for neighbouring shots). The curves
(start/end values, frames, easing) are planned in timeline.json — follow them
(the plan text in `livecode[].plan` is the intent).

### Subtitles (lib/subs.js)
Automatic. Every narration line of timeline.json shows at the bottom from its
start frame until its voice ends (+14 frames). The robot's lines are orange.
Pass `Shot.init({ id, subs: false })` only for shots that draw subtitles
themselves.

### Music (audio/music.js) — only for scene 12
`Music.sample(t)` → [L, R] exact audio signal at film time t (seconds; film
frame F starts at t = (F−1)/40). `Music.mono(t)`, `Music.notesAt(t)`,
`Music.osc(wave, phase)`, `Music.sin1(phase)`, `Music.ROOT` (110), `Music.J`
(just ratios). Everything is computed from formulas — draw with the same functions.

### Voice data (lib/voicedata.js)
`VOICEDATA.env[id]` loudness 0..1 per film frame of line `id`,
`VOICEDATA.wave[id]` [min, max, min, max, ...] at 240 pairs per second.
Narration list: `TIMELINE.narration` ({id, start, dur, who, text}).

## 5. Handoffs between scenes

Scenes are built in parallel, so the first/last frames at scene borders are
fixed here:

| border | last frame of the earlier shot = first frame of the next shot |
|---|---|
| 005 → 006 (H1) | Robot `--size:200; --bx:960; --by:660`, front view, class `idle`, nothing else on the stage. |
| every other scene border | Plain `#0d0d0d`, nothing else. The first shot of a scene builds its content up from nothing; the last shot of a scene removes it (hop out, fold, zoom into black, wipe). |
| 097 → 098 | Plain `#0d0d0d`. |
| film start (001 frame 0) | Pure black `#000`/`#0d0d0d`, nothing else. |

## 6. Review loop (mandatory after every shot)

1. `node tools/stills.js NNN` → `render/stills/NNN.png`: a contact sheet of
   frames 0, 25 %, 50 %, 100 % (with frame numbers). Look at it (Read tool).
   `node tools/stills.js NNN --at=0,40,80` gives full-size single frames.
   Console errors of the page are printed — there must be none.
   `node tools/review.js 30-42` makes sheets with 4 frames per shot, 4 shots per sheet.
2. Check: overlaps, clipped text, the robot colliding with text, live code
   number ≠ what the robot shows, readability (min ~20 px text), empty/boring
   frames, hard jump from the previous shot's last frame, subtitle band
   blocked, anything that looks broken. Fix, then check again.
3. Real bugs you find and fix: before fixing, copy the file to
   `fixes/<TAG>-NNN-before.html` (it still works from there: same `../lib`
   paths), save the before still and the after still next to it, and log it in
   `fixes/<TAG>.md`: shot, frame, what was wrong, the cause, the exact line(s)
   changed (before → after). One real bug becomes the story of scene 12, so be
   precise and keep the working before-file.
4. `node tools/determinism.js NNN <f>` checks that a frame is identical
   whether played through or opened directly.

## 7. What not to touch

Do not edit `lib/`, `timeline.json`, `tools/plan.js`, `audio/`, `voice/`,
`record.js` or other scenes' shots. If you need a change there (a new
narration timing, a lib feature, a live code curve), implement it locally in
your shot if possible, otherwise describe the change in your report.

## 8. Real miniature shots

`Shot.iframe(parent, shotId, localFrame, css)` embeds another shot as a still
(`shots/NNN.html?f=N&nosubs`). The stage inside scales itself to the iframe
size, so a 192×108 iframe renders cheaply. Create them in your script right
after `Shot.init` — the clock waits until every iframe has drawn its still.
They are static: to suggest motion, move/scale the iframes. Keep the count
reasonable (≤ ~12). `Shot.iframe(parent, 'fixes/x-before.html', f, css)`
also takes a path relative to the project folder.
