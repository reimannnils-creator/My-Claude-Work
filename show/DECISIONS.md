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
