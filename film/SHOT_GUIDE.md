# Shot guide — how a shot of "Frame by Frame" is written

Every shot is one standalone HTML file `shots/NNN.html` that plays in a normal
browser, and shows exactly one frame as a still with `?f=120`. Shots 033–039
(scene 6) are the reference implementation — read them first.

## 1. Rules (non-negotiable)

- Everything on screen is HTML/CSS/JS (canvas 2D is fine). No images, no
  video, no external files, no web fonts, no emoji. Font: the system mono font
  (`var(--mono)` = DejaVu Sans Mono). Character width = 0.6021 em.
- Colours: background `#0d0d0d`, text `#d8d8d0` (`--fg`), secondary `--dim`
  `#7c7c76`, structure `--faint` `#2a2a28`, ONE accent `--acc` `#ff7a1a`.
  `--err`/`--ok` (red/green) exist for scene 13 only.
- Calm, precise, lots of negative space. Motion is always eased (use the
  easing names below). Linear only when intentional (counters, clocks,
  constant-speed demonstrations) — say so in a comment.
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
- Blink is an original character: an orange rounded square with two pixel
  eyes. No brands, logos, existing mascots or known characters anywhere.
  Do not write product names on screen except where the script says so.
- Keep the frame's bottom band (y > 950) free of important content: subtitles
  appear there automatically (lib/subs.js, from timeline.json narration).
  Side margins ≥ 80 px for text.
- Every shot has its own visual idea (framing, perspective, composition,
  motion). No two consecutive shots may look the same. Transitions (cut,
  wipe, zoom, match cut via Blink) are animated inside the shots.
- Keep it cheap to render: < ~3000 DOM nodes, no large `filter: blur()` on
  big areas, no huge box-shadows on hundreds of elements. Canvas is fast.

## 2. Frames and time

- Film: 30 fps, 18000 frames, film frames F are **1-based** (F1..F18000).
- In a shot, local frame `f` is **0-based**: `f = F - shot.start`.
- 90 BPM: 1 beat = 20 frames = 666.67 ms, 1 bar = 80 frames.
- 1 frame = 33.333 ms. In CSS, prefer `Shot.kf` (keys in frames) over
  hand-written ms. If you write CSS @keyframes, compute ms = frames × 33.333.

## 3. File skeleton

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>0NN</title>
<link rel="stylesheet" href="../lib/theme.css">
<link rel="stylesheet" href="../lib/blink.css">
<style>
  /* Shot 0NN — "Title". One sentence about the visual idea. */
  ...
</style>
</head>
<body>
<div class="stage">
  ...
  <div class="blink" id="b" style="--size:360; --bx:1400; --by:720"></div>
</div>
<script src="../lib/timeline.js"></script>
<script src="../lib/seeded.js"></script>
<script src="../lib/ease.js"></script>
<script src="../lib/clock.js"></script>
<script src="../lib/blink.js"></script>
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

Script order matters: timeline → seeded → ease → clock → blink → (livecode)
→ subs → shot → your code. `Shot.init` must be called in the first inline
script. Optional extras (load only if needed, they are big):
`../lib/sources.js` (window.SOURCES: verbatim text of project files, e.g.
`SOURCES['shots/026.html']`), `../lib/voicedata.js` (window.VOICEDATA),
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

### Blink (lib/blink.css + lib/blink.js)
Markup: `<div class="blink" id="b" style="--size:360; --bx:1400; --by:720"></div>`
(body and eyes are added automatically). `--bx/--by` = bottom-centre anchor
on the stage (px). Custom properties (all registered, all animatable):

| prop | meaning | rest |
|---|---|---|
| `--x`, `--y` | offset in px | 0 |
| `--sx`, `--sy` | squash & stretch (origin: bottom centre) | 1 |
| `--rot` | tilt, degrees | 0 |
| `--op` | opacity | 1 |
| `--r` | corner radius in px at 360 px size (scales with size) | 24 |
| `--size` | edge length px | 360 |
| `--eo` | eye openness (0.08 = closed) | 1 |
| `--lx`, `--ly` | eye direction −1..1 | 0 |
| `--es` | eye scale (1.3 = wide/startled) | 1 |
| `--glow` | glow strength | 1 |
| `--bx`, `--by` | anchor | 960, 720 |

Classes: `idle` (periodic eye blink), `cursor` (the body blinks like a
terminal cursor, on the beat), `asleep` (no eyes: a plain cursor block),
`ghost` (outline copy). `Blink.make(parent, {size, bx, by, cls, id})`
creates one in code. `Blink.glyphs(parent, {n, size, seed})` returns a grid
of characters filling his body (for "falls apart into characters").
Blink can: blink like a cursor, blink his eyes, jump, squash & stretch, tilt,
split into copies and merge, fall apart into characters and reassemble.

### Shot (lib/shot.js)
- `Shot.init({ id, sfx })` — sets up everything. `sfx` = sound cues:
  `[[localFrame, type, {gain, pitch}]]`. Types (audio/sfx.js): `key` (one
  typed character), `enter`, `jump` (square wave, falling pitch), `land` (low
  sine impulse), `snap` (small click, blocks snapping), `pop`, `blip`, `tick`,
  `whoosh`, `shutter`, `error` (buzz), `ok` (chime), `swell`, `thud`, `chirp`.
  Typing of live code lines is added automatically — don't add it. For
  other typing (scene 2), add one `key` per character.
- `Shot.kf(el|selector, prop, [[f, value, ease], ...])` — one Web Animation
  across the whole shot; keys in local frames; the ease belongs to the segment
  that ENDS at that key. Works for any CSS property incl. registered custom
  properties (`--x`), `opacity`, `translate` ('10px 20px'), `scale` ('1 0.5'),
  `color`, `clip-path`, ... Before the first key the first value holds, after
  the last key the last value holds.
- `Shot.kfs(el, { prop: keys, ... })`.
- `Shot.F(f)` / `Shot.f(F)` convert local ↔ film frames.
- Register your own animatable numbers with `@property` in the shot's CSS
  (see 033: `--spread`, `--ry`).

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

### Live code (lib/livecode.js)
```html
<div class="live-file" id="file" style="left:120px; top:418px">shots/0NN.html</div>
<code id="code" style="top:500px">rotate:-8deg;</code>
```
`LiveCode.mount({ id: 'rotate', el: '#code', target: b, onFrame(values, F, f) {}, readoutExtra(v, F) {} })`
The id refers to `timeline.json` → `livecode`. The text in `<code>` must be
exactly the `line` there (checked). The library types it in (1 char / 2
frames), writes the curve value as the custom property on `target`
(Blink), reads it back from `getComputedStyle(target)` and shows exactly that
number in orange. Blink's CSS draws with the same property. So: the number
on screen is always the value Blink is drawn with. Default layout: left 120
px, font 72 px, centred vertically around y 536 (`top:500px`) — Blink large
(360) on the right, e.g. `--bx:1400; --by:720`. You may change the vertical
position/tilt/camera per shot, but the line stays large, on the left, fully
visible; Blink large on the right. `onFrame` gets the live values so other
drawings (graphs, boxes) can use the same value. `LiveCode.value(id, prop, F)`
gives a curve value for any film frame (for neighbouring shots).

### Subtitles (lib/subs.js)
Automatic. Every narration line of timeline.json shows at the bottom from its
start frame until its voice ends (+14 frames). Blink's lines are orange.
Pass `Shot.init({ id, subs: false })` only for shots that draw subtitles
themselves as part of the picture (scene 11 might).

### Music (audio/music.js) — for scene 10
`Music.sample(t)` → [L, R] exact audio signal at film time t (seconds; film
frame F starts at t = (F−1)/30). `Music.mono(t)`. `Music.notesAt(t)` → notes
sounding at t: `{note, level, f}` (note.wave: 'sine'|'tri'|'saw'|'square',
note.kind: 'tone'|'kick'|'hat'|'snare'|'wood'|'bell'). `Music.osc(wave,
phase)` basic wave by name (phase in cycles). `Music.sin1(phase)`.
`Music.ROOT` (110), `Music.J` (just ratios: `J['3/2']`), `Music.BEAT`.
Everything is computed from formulas — draw with the same functions.

### Voice data (lib/voicedata.js) — for scene 11
`VOICEDATA.env[id]` loudness 0..1 per film frame of line `id`,
`VOICEDATA.wave[id]` [min, max, min, max, ...] at 240 pairs per second.
Narration list: `TIMELINE.narration` ({id, start, dur, who, text}).

## 5. Handoffs between scenes (exact states)

Scenes are built in parallel, so the first/last frames at scene borders are
fixed here. A shot may of course do anything in between.

| border | last frame of the earlier shot = first frame of the next shot |
|---|---|
| HOME TERMINAL (scene 1 and scene 16 must match) | Terminal window `.term` at left 160, top 120, 1600 × 740, bar title `~/film`. Prompt text `~/film $` in `--dim`, font 44 px, line-height 60 px, at stage left 240, top 460. The cursor is Blink (`blink cursor asleep` before he wakes): `--size:44; --bx:500; --by:512`. |
| 016 → 017 | Plain background; the only thing on screen is one orange dot, 12 px circle `--acc`, centre at (160, 540). 017 draws the timeline line out of it. |
| 032 → 033 | Plain background, nothing else: Blink `--size:360; --bx:960; --by:720`, front view, no rotation, eyes neutral (--lx 0, --ly 0), class `idle`. |
| 039 → 040 | Blink `--size:200; --bx:300; --by:800`, --lx 0.6, --ly 0, no tilt; floor line: 2 px `--faint` across the full width at top 801 px. Nothing else. |
| 058 → 059 | Plain background. A horizontal axis line, 1 px `--faint`, at y 540 across the full width. 41 dots (8 px circles, `--fg`) at x = 160 + 40·k (k = 0..40), y = 540 − 160·sin(2π·(x − 160)/480). 059 draws the continuous 110 Hz wave through them. |
| 079 → 080 | The camera has pushed into a monitor until its screen fills the frame: plain `#0d0d0d`, nothing else. |
| 087 → 088 | Plain background, nothing else. |

## 6. Review loop (mandatory after every shot)

1. `node tools/stills.js NNN` → `render/stills/NNN.png`: a contact sheet of
   frames 0, 25 %, 50 %, 100 % (with frame numbers). Look at it (Read tool).
   `node tools/stills.js NNN --at=0,40,80` gives full-size single frames.
   Console errors of the page are printed — there must be none.
2. Check: overlaps, clipped text, Blink colliding with titles/text, live code
   number ≠ what Blink shows, readability (min ~20 px text), empty/boring
   frames, hard jump from the previous shot's last frame, subtitle band
   blocked, anything that looks broken. Fix, then check again.
3. Real bugs you find and fix: before fixing, copy the file to
   `fixes/<TAG>-NNN-before.html` (it still works from there: same `../lib`
   paths), save the before still (`render/stills/...png` → `fixes/<TAG>-NNN-before.png`)
   and after still, and log it in `fixes/<TAG>.md`: shot, frame, what was wrong,
   the cause, the exact line(s) changed (before → after). The clearest bug
   of the whole project becomes the story of scene 13, so be precise.
4. `node tools/determinism.js NNN <f>` checks that a frame is identical
   whether played through or opened directly.

## 7. What not to touch

Do not edit `lib/`, `timeline.json`, `audio/`, `voice/`, `record.js` or other
scenes' shots. If you need a change there (a new narration timing, a lib
feature, a live code curve), implement it locally in your shot if possible,
otherwise describe the change in your report.

## 8. Real miniature shots (film strip, mosaic)

`Shot.iframe(parent, shotId, localFrame, css)` embeds another shot as a
still (`shots/NNN.html?f=N&nosubs`, no subtitles). The stage inside scales
itself to the iframe size, so a 192×108 iframe renders cheaply. Create them in
your script right after `Shot.init` — the clock waits until every iframe has
drawn its still. They are static: to suggest motion, move/scale the iframes,
or swap visibility between a few preloaded stills. Keep the count reasonable
(≤ ~110 per shot). A shot that is not written yet shows an empty frame.
