# Decisions

Everything here was decided autonomously while making the film; the reasons are
written down so the choices can be checked or changed.

## Environment and tools (checked first)

| need | options tried, in order | used |
|---|---|---|
| Browser | Playwright's pre-installed Chromium (`/opt/pw-browsers`, never `playwright install`) | **Playwright 1.56.1 + Chromium headless shell 141**. Worked first time. |
| ffmpeg | system ffmpeg → Playwright's ffmpeg (has no H.264 encoder) | **system ffmpeg 6.1.1** (`/usr/bin/ffmpeg`) with libx264 and the native AAC encoder. |
| TTS | Piper (English `ryan`) → espeak-ng | **Piper 1.8 (`pip install piper-tts`)**. Hugging Face is blocked here; the voice tarballs of the Piper GitHub release `rhasspy/piper` tag `v0.0.2` (`voice-en-us-ryan-high`, `voice-en-us-ryan-medium`) download fine. Narrator: `en_US ryan high`; robot: `ryan medium`, pitched up 3 semitones with the tempo preserved (`asetrate` + `atempo`). espeak-ng was not needed. |
| Fonts | system monospace only | **DejaVu Sans Mono** (installed), fallback Liberation Mono. No web fonts. |
| CPU | — | 4 cores → 3 parallel capture browsers (cores − 1). |

## Reuse of the previous film's toolchain

The repo `reimannnils-creator/my-claude-work`, branch `claude/wonderful-pascal-0eyt8y`, folder `film/` ("Frame by
Frame") was reachable. `film/` was copied to `show/` (the original stays untouched on its own branch) and adapted:

- 30 → **40 fps**, 18000 → **24000 frames**, 90 → **120 BPM**; every `30`, `18000`, `17940`, `1000/30`,
  `33.33` was removed. The frame rate comes from `timeline.json` (`fps`, `frames`, `silenceFrom`,
  `framesPerBeat`) → `lib/timeline.js`: `clock.js`, `shot.js`, `subs.js`, `livecode.js`, `voice.js`, `build.js`,
  `record.js`, `check.js`, `voicedata.js` all read it. `music.js` and `sfx.js` have their own constants
  (`FPS = 40`, `BPM = 120`, silence from F23921) because they also run in Node without the page.
- the character **Blink** (orange cursor block) was replaced by the new **robot** (`lib/robot.css`,
  `lib/robot.js`): rounded orange box, visor with two pixel eyes, antenna with a glowing tip, two stub feet, no
  arms. All motion is CSS custom properties registered with `@property`.
- the whole content (13 scenes, 100 shots, narration, live code, music) is new.

## The lessons of the previous production (all applied from the first line)

1. Every animation is paused when it is created (`Element.prototype.animate` is wrapped, `* {animation-play-state:
   paused !important}`); only the clock moves them.
2. All capture browsers: `--disable-partial-raster --disable-accelerated-2d-canvas --force-color-profile=srgb
   --font-render-hinting=none --disable-lcd-text`.
3. camelCase property names, non-decreasing keyframe offsets, one animation per property per element
   (`Shot.kf` converts names; `Shot.hops` merges the keys of a whole choreography).
4. Numbers are animated with `@property` custom properties and read back with `getComputedStyle`.
5. `requestAnimationFrame` is faked in `rec` mode; `?f=` stills get the real one back and the tools poll by interval.
6. Canvas: `ctx.reset()` every frame.
7. Miniature pages (iframes) never nest, ≤ 12 per shot, the robot's layer is never scaled. New: an iframe that
   never reports "ready" (missing page) is released a few seconds after it loaded, so one broken miniature can not
   freeze a shot (`lib/shot.js`).
8. `aresample=48000:filter_size=64` after `atempo` (soxr hangs).
9. The final render runs in the background.
10. Audio sync is verified by cross-correlation (`tools/check.js`).
11. The MP4 is split into parts ≤ 29 MiB for delivery (`JOIN.txt` with the join command and a SHA-256).
12. Shots were built by parallel builder agents from SHOT_GUIDE, a per-scene brief generated from
    `timeline.json` and fixed handoff states; everything was reviewed again centrally.

## Time base

- 40 fps, 24000 frames = exactly 10:00.000. 120 BPM: 1 beat = 20 frames, 1 bar = 80 frames. Every shot is a
  multiple of 20 frames (≥ 80, average 240); every scene starts on a beat.
- Film frames are 1-based (F1…F24000); local shot frames are 0-based (`shots/033.html?f=0` is the first frame).
- Digital silence from **F23921** (the last 80 frames = 2.000 s).

## The plan and the timeline

- `tools/plan.js` (scenes, shot lengths and ideas, narration starts, live code curves) +
  `tools/narration.js` (the spoken lines) + `voice/durations.json` (measured lengths) →
  `tools/make-timeline.js` → `timeline.json` (single source of truth) → `tools/timeline.js` validates it
  (exactly 100 gap-free shots, multiples of 20, scenes add up, 24000 frames, lines inside their scenes and not
  overlapping, live code lines 10-20 characters and on screen ≥ 60 frames after typing).
- Narration: 133 lines (≈ 316 s of speech), ≤ 12 words each, calm and short; the narrator addresses the robot as
  "Claude". The naming joke is made once, in scene 1. The honest beat of scene 4 is spoken ("in this film, Claude
  flips the switches himself … in a real chat, you click the model menu yourself"). Lines that did not fit were
  shortened, never sped up. Facts only from the fact sheet; no prices, benchmarks or performance numbers on
  screen or in the voice.
- Subtitles are rendered inside the shots (`lib/subs.js`), snap in on the start frame and out 18 frames after the
  voice ends; the robot's lines are orange. The bottom band (y > 950) is free of content.

## The live code rule

- The value is written once as a CSS custom property on a rig element that is drawn with it (the robot, a card he
  rides, a lever, a dial, a window row, a laptop lid, the thought bubble …) and the digits are read back with
  `getComputedStyle` (`lib/livecode.js`). The line in each shot's `<code>` is verbatim `timeline.json` →
  `livecode[].line` (checked at runtime). 1 character per 2 frames, ≥ 60 frames on screen afterwards, orange
  tabular numbers.
- Ten lines (one per planned shot): `translate:640px 0;`, `rotate:-30deg;`, `translate:0 -240px;`,
  `rotate:135deg;`, `scale:1.4;`, `left:1200px;`, `column-gap:24px;`, `rotate:-80deg;`, the real fix line of
  scene 12, `opacity:1;`.

## The credit line

The request "a Movie Coded by Claude …" is shown on the title card (shot 004) and in the outro (shot 100), next to
"Facts as of October 2026". The wording is kept out of the source tree on purpose: it is read from the git-ignored
file `credits.local.txt` by `tools/credits.js`, which generates the git-ignored `lib/credits.js`
(`window.CREDITS`). Shots only read `window.CREDITS.movie`. Without that file a neutral default
("A Movie Coded by Claude") is shown.

## Colours and style

Background `#0d0d0d`, text `#d8d8d0`, one accent `#ff7a1a` (tints of it for dim states, glows and the robot's
visor). A muted red and green exist only for the bug marker and the check mark of scene 12. System monospace font
only. No logos or brand marks anywhere; product names are plain text; devices are CSS outlines.

## Music (`audio/music.js`)

Computed from formulas to a 48 kHz WAV. Root 110 Hz, just-intonation ratios (9/8, 6/5, 5/4, 4/3, 3/2, 5/3, 7/4,
15/8, 2/1 …), sine / triangle / square / sawtooth built from partials, envelopes, drums from pitch-swept sines and
hash noise averaged over neighbours (filtered noise). The synthesis is stateless: `Music.sample(t)` gives the
exact signal at any time, so the waves drawn in scene 12 come from the very formulas that play.

| scene | character |
|---|---|
| 1 | 110 Hz drone fading in with a slow beating twin; a sparkle when the eyes open; the fifth for the title card |
| 2 | the pulse starts (soft kick on every beat), a plucked rising arpeggio, a shimmer for the sync lines |
| 3 | warm triangle bass on every second beat, plucked sine blips, a sine that rises with the sliding card (follows the live code curve) |
| 4 | woodblock tick on every beat, a low sine on every bar, a chord when the menu opens |
| 5 | a new sound per model: Haiku thin sine plucks on sixteenths; Sonnet warm triangle chords; Opus deep saw pad and slow bass; Fable wide stacked fifths and octaves with a rising bell arpeggio; Mythos a held dissonant 7/4 over a locked drone |
| 6 | more voices as the dial turns up (Low: drone alone; Medium + fifth; High + third and pulse; Extra high + arpeggio; Max + saw pad, hats, bass); a tone that follows the dial value |
| 7 | sparse sine "thoughts" with a decaying echo; a sine that swells with the thought bubble |
| 8 | terminal rhythm: muted plucks on sixteenths, triangle bass, kick and snare |
| 9 | bright bell arpeggio in a major mode, a shimmer, the kick enters at the export |
| 10 | a calm hum and a steady wood-block tick; the melody drops an octave when the lid closes |
| 11 | the quiz: fast sixteenth saw arpeggio, hats, driving kick, a bell on every verdict |
| 12 | stripped to its mathematics: a sine, then its harmonics one by one |
| 13 | the 110 Hz root alone, fading out; digital silence from F23921 |

Sound effects are made from the same engine (`audio/sfx.js`): typing = noise bursts, hop = square wave with falling
pitch, landing = low sine impulse, switch = click + thump, etc. The cues are declared by the shots
(`Shot.init({ sfx })`, `Shot.hops`) and collected into `timeline.json` by `tools/collect.js`.

## Mixing

The music sits at −9 dB under a side-chain compressor keyed by the voice (automatic ducking), sound effects on top,
voice on top of everything; the whole mix is normalised to −16 LUFS (two-pass `loudnorm`) and gated to digital
silence from F23921.

## How the 100 shots were built

- Foundation first (toolchain, robot, plan, narration, voice, music, SHOT_GUIDE), then three reference shots by the
  lead (001, 002 the wake-up; 031 the live-code staircase) to prove robot, hops, live code, recording and determinism
  end to end (`tools/determinism.js 31 150`: 0 differing values).
- Nine parallel builder agents (A scenes 1, 2, 13; B scene 3; C scenes 4 + 7; D scene 5 first half; E scene 5 second
  half + scene 9; F scene 6; G scene 8; H scene 10; I scene 11) worked from SHOT_GUIDE.md, a per-scene brief generated
  from `timeline.json` (`node tools/brief.js N`) and fixed handoff states between scenes (every scene starts and ends on
  an empty stage; 005→006 is a robot match cut; 030→031→032 is fixed pixel by pixel). The lead built scene 12
  (091-097) from the real bug log. Scene 5 was split between two builders on purpose: every model has its own look.
- Central review of all 100 shots: `tools/review.js` (5 frames per shot, 20 sheets), `tools/lint.js` (page errors,
  subtitle band, text under 20 px, margins), `tools/boundaries.js` (PSNR between the last frame of a shot and the first
  of the next: every boundary ≥ 28 dB; the only hard cuts, inside scene 12, got a short dip to the background colour),
  `tools/determinism.js` (played-through frame == directly opened frame).
- Bugs: ~60 real bugs were logged (FIXES.md, fixes/). The one told in scene 12 is E-071 (the number moved but the robot's
  eyes did not: his own CSS declaration beat the inherited value) — a bug against the film's own central rule. Its
  live line is trimmed to `#b { --cg: 77; }` (16 characters) because the real changed line is 52 characters long; the full
  real diff is shown in shot 096.
- Honest notes: where a builder fixed a bug in place before saving the old file, the "before" file was rebuilt from the
  finished shot by putting the faulty lines back (said in each log). `fixes/E-071-before.html` is the original.

## Final render (measured)

- `node record.js`: all 100 shots at 1920×1080 / 40 fps with 3 parallel browsers in **1024 s (17 min)**; the per-shot
  times add up to 3058 s (mean 30.6 s, median 28.1 s per shot; every shot's time is in RENDER_TIMES.txt). Typical shots
  record at 8-15 frames/s per browser; the slowest are the quiz shots 083-090 with a JS camera (4.2-4.5 frames/s). No
  quality reduction was needed (resolution and frame rate were never lowered).
- `node build.js`: join, audio render, mix, two-pass loudness and mux in 127 s.
- Result `claude-explained.mp4`: H.264 High, yuv420p, 1920×1080, **40 fps constant, exactly 24000 frames, 600.000 s**,
  AAC 48 kHz stereo 256 kb/s, −16.1 LUFS integrated, 95 MB. `tools/check.js`: all checks pass (100 gap-free shots, frame
  count, duration, audio in sync with the voice track at 0 ms offset, silence from F23921).
- The silent tail: the mix is gated to exact zeros from F23921 (598.000 s). After the AAC encode the first 20 ms still
  carry ≤ 5/32768 (codec overlap), then every sample is exactly 0 until the end.
- A 720p preview (every 4th frame, 10 fps) was rendered first (187 s) and reviewed (`npm run preview`).

## Design v2: more colour (requested after the first delivery)

The first cut followed the brief literally (one orange accent). On request the film got a **colour system** and a richer
design (full rules in DESIGN_V2.md); this deliberately replaces the "exactly one accent colour" rule:

- The robot (`--bot`) and the live code numbers (`--num`) stay orange in every scene: the two constants of the film.
- Every scene has its own accent hue (`timeline.json` `scene.theme`, shots may override with `shot.theme`): map cyan, chat
  blue, menu indigo, models per model, effort gold + a cool-to-hot ramp, thinking lavender, Claude Code terminal green,
  Design pink, Cowork teal, quiz yellow, making-of cyan, prompt orange. `Shot.init` writes `--acc`, `--acc2`, `--bg-a`,
  `--bg-b` on the stage (registered `<color>` properties, so they can be animated); a shot whose theme differs from the
  previous shot of the same scene cross-fades the colours during its first 30 frames (scene 5: one theme per model).
- Fixed colours: Haiku mint, Sonnet blue, Opus violet, Fable gold, Mythos crimson; effort Low cyan, Medium green, High
  gold, Extra high pink, Max violet; named colours `--c-*`; tints always via `color-mix`.
- Every scene gets two soft drifting colour glows and a faint tinted dot grid behind the content (`.bgfx`, driven by the
  global film frame so it continues across shots, fading in over the first 36 frames of a scene and out over the last 36 so
  scene borders still start and end on the plain stage).
- Scene 12: the 100-tile grid is a colour map of the film (each tile in the colour of its scene), the bug scene is red
  (`bug` theme), turns green with the fix (`ok`), voice cyan, music violet.
- No hex literal of the old orange remains outside the robot and the live numbers (checked with grep).

### Design v2 — how it was done (and what was lost)

- The nine builder agents were started on the colour rework but stopped by the user (usage limit) after about half of
  the shots. The rest was converted centrally with `tools/recolor.js` (the old orange highlight literals become
  `var(--acc)` / `color-mix` tints, CSS backgrounds become an accent gradient), plus targeted hue overrides: scene 2
  devices (phone pink, tablet violet, laptop blue, browser cyan, terminal green, editor gold), scene 3 platforms and panels,
  scene 6 follows the effort ramp live (the stage accent and the background glow take the colour of the current dial
  value: cyan, green, gold, pink, violet), scene 12 red turning green with the fix.
- Files left half-edited by the stopped agents were rolled back to the last working version and recoloured by script
  (shots 006-010, 013, 014, 023-027, 033), so their richer v2 redesign is not in this cut. Everything else keeps the
  builders' redesign (scenes 5, 6, 8, 9, 10, 11 and the Haiku/Sonnet/Opus worlds).
- Checks after the rework: 0 page errors in the 100-shot review, `tools/boundaries.js`: no hard cut at any shot boundary,
  scene borders still plain.
