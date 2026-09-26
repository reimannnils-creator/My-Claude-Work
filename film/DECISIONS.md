# Decisions

Everything here was decided autonomously while making the film; the reasons are
written down so the choices can be checked or changed.

## Environment and tools (section 4 of the brief)

| need | options tried, in order | used |
|---|---|---|
| Browser | Playwright's bundled Chromium | **Playwright 1.56.1 + its Chromium 141 headless shell** (pre-installed under /opt/pw-browsers). Worked first time. |
| ffmpeg | system ffmpeg → ffmpeg-static → imageio-ffmpeg | The pre-installed Playwright ffmpeg has no H.264 encoder. The Ubuntu archive was reachable, so **system ffmpeg 6.1.1 (apt)** with libx264 and the native AAC encoder. |
| TTS | Piper → espeak-ng → other | **Piper 1.8 (pip `piper-tts`)**. The voice download from Hugging Face is blocked by the network policy; the Piper project's GitHub release v0.0.2 still ships the classic voices, which are reachable. Narrator: `en_US ryan (high)`. Blink: `en_US ryan (medium)`, pitched up 3 semitones with tempo preserved (ffmpeg `asetrate`+`atempo`). espeak-ng was installed as the fallback but is not needed (Piper uses its phonemiser internally). |
| Fonts | system monospace only | **DejaVu Sans Mono** (apt `fonts-dejavu-core`), fallback Liberation Mono. No web fonts. |
| CPU | — | 4 cores → **3 parallel browsers** (cores − 1) for recording. |

## Rendering

- **Controlled clock** (lib/clock.js): every shot runs on a clock that is set per
  frame. All CSS animations and Web Animations are paused and their
  `currentTime` set to exactly `f × 33.333 ms`; `performance.now`, `Date.now`
  and `requestAnimationFrame` are replaced; `Math.random` throws.
- **Screenshots through the DevTools protocol** (`Page.captureScreenshot`, JPEG
  q94) piped straight into ffmpeg's stdin. No frame is ever written to disk.
  Each shot is encoded as its own H.264 segment (libx264, CRF 15, preset slow,
  `-tune animation`, yuv420p, BT.709 tagged) and the 100 segments are joined
  with the concat demuxer without re-encoding.
- **Render speed measured on shot 033** (the heaviest 3D shot of scene 6):
  14.5 frames/s for one browser at 1920×1080. The full film therefore fits
  comfortably in this environment at full resolution and frame rate — no
  quality reduction was needed.
- **Pixel-exact determinism**: a frame is identical whether the shot is played
  through (`?rec` + `__setFrame` 0..N) or opened directly (`?f=N`). The first
  test found tiny anti-aliasing differences (max 3/255) caused by Chromium's
  partial raster invalidation; `--disable-partial-raster` fixed it
  (tools/determinism.js, FIXES.md).
- **No animation ever runs freely**: CSS animations start with
  `animation-play-state: paused`, every Web Animation is paused the moment it
  is created, only the clock moves them. Two recordings of the same shot are
  bit-identical, and `?rec` stepping, `?rec` jumping and `?f=` stills give the
  same pixels (checked with tools/determinism.js on every shot type).
  Known limit: a handful of canvas pixels (≤ 48 values of 6.2 million, in
  051 and 059) can differ between the three access paths because of when
  Chromium rasterises a canvas; the recording itself is reproducible.
- **Miniature shots inside shots** (film strip, mosaic, browser windows) are
  real pages (`Shot.iframe`), not pictures. A miniature does not nest further
  (a shot shown inside another shot draws empty tiles for its own
  miniatures), otherwise the mosaic loaded chains of pages for a minute.
- Chromium flags for all capture tools: `--disable-partial-raster`,
  `--disable-accelerated-2d-canvas`, `--force-color-profile=srgb`,
  `--font-render-hinting=none`, `--disable-lcd-text`.
- Shots open from `file://`, where `fetch()` of JSON is blocked, so
  `timeline.json` is published to `lib/timeline.js` (tools/timeline.js), real
  source files to `lib/sources.js` and voice envelopes to `lib/voicedata.js`.

## The live code rule

- The number on screen and Blink come from one CSS custom property: the curve
  value (timeline.json) is written once as e.g. `--r` on Blink, Blink's CSS
  draws with `var(--r)`, and the digits are read back with
  `getComputedStyle(blink).getPropertyValue('--r')` (lib/livecode.js).
- The `<code>` element in each shot contains the line verbatim and is checked
  against timeline.json at runtime.
- Numbers are integers, or two decimals while a fractional value moves
  (`scale:1.30 0.70`, `opacity:0.47`), and plain integers when they land on
  one (`scale:1 1`, `opacity:0`). One decimal would have made Blink visibly
  step, because he is drawn with exactly the displayed value.
- A number shows its live value as soon as it has been typed, so
  `translate:240px 0;` reads `translate:0px 0;` right after typing and counts
  up to its verbatim value 240. `const FPS = 30;` counts 1 → 30.
- Lines without a number: `transition:none;` highlights the keyword `none`
  (written to Blink as `--tr` and read back); `s += Math.sin(w*t);`
  highlights `w` and shows `w = 1.00` below, the value of `--w`;
  `f0 = sec * 30;` shows the running `sec` below.
- `-framerate 30`: the value stays 30; a beat pulse `--beat` on Blink scales
  both the orange 30 and Blink.

## Building 93 shots in parallel

- After the foundation and scene 6 (the reference) were done and reviewed,
  the remaining scenes were written by five parallel builders (scenes 1–3,
  4–5, 7–9, 10–12, 14–16) working from SHOT_GUIDE.md and a per-scene brief
  generated from timeline.json (briefs/). Scene 13 was written last by hand,
  because it tells the story of a real bug. Scene borders have fixed handoff
  states (SHOT_GUIDE.md §5) so cuts match. Every scene was reviewed again
  centrally with tools/review.js (frames 0, ⅓, ⅔, last of every shot).
- In scene 4, shot 021, Blink is smaller than in other live code shots (150
  px) because he stands on box number `--fps` of a 30-box strip.

## Timeline

- 16 scenes as specified; the shot split, every shot's idea, all live code
  curves and all narration start frames are in timeline.json.
- Film frames are 1-based (F1…F18000) as in the brief; local shot frames are
  0-based (`?f=0` is the first frame of a shot).
- Scene changes are on beats automatically: every scene and shot length is a
  multiple of 20 frames.

## Voice

- Narration written for calm, short sentences (≤ 12 words). The narrator is
  slowed slightly (Piper length scale 1.12) for a calmer pace; nothing is ever
  sped up. Lines that did not fit their window were shortened (n62).
- Subtitles are rendered inside the shots (lib/subs.js), snap in on the start
  frame and out 14 frames after the voice ends. Blink's lines are orange.
- The film's music is ducked under the voice with a side-chain compressor keyed
  by the voice track; the mix is normalised to −16 LUFS (two-pass loudnorm)
  and hard-gated to digital silence from F17940.

## Music

- Stateless additive synthesis (audio/music.js): every note is a sum of sine
  partials (sine/triangle/square/saw recipes with a spectral tilt as the
  "filter") under an envelope; drums are pitch-swept sines and hash noise
  averaged over neighbouring samples (filtered noise). Because it is
  stateless, `Music.sample(t)` gives the exact signal at any time, which is how
  scene 10 draws the waves from the same formulas that play.
- Root 110 Hz, just ratios 9/8, 6/5, 5/4, 4/3, 3/2, 5/3, 7/4, 15/8, 2/1.
  Each scene has its own voice set (see timeline.json "music").
- The tone in scene 6 follows the border-radius curve (an octave per 156 px),
  the tone in scene 10 is 110·w Hz with w from the live code curve, and the
  bell pattern in scene 9 is chosen by `seeded(42)`, changes with 43 and
  returns identically with 42.

## Colours

- One accent (orange #ff7a1a). Scene 13 uses a muted red and a green for the
  bug marker and the check, because the brief asks for "marked red … green".

## Final render (measured)

- `node record.js`: all 100 shots at 1920×1080/30 fps with 3 parallel
  browsers in **23 min (1377 s wall clock)**; the per-shot times add up to
  4127 s (mean 41 s, median 17.6 s per shot; every shot's time is in
  RENDER_TIMES.txt).
- Typical shots record at 7–14 frames/s per browser. The slowest are the
  mosaic shots, which show all 100 shots as live miniature pages at once:
  093–095 ≈ 0.3 frames/s (≈ 9–10 min each), 096 0.6, 092 1.0, 088 1.8.
- `node build.js`: joining, audio render, mixing, two-pass loudness and muxing
  in under 2 min.
- Result `frame-by-frame.mp4`: H.264 High, yuv420p, 1920×1080, 30 fps,
  exactly 18000 frames, 600.000 s, AAC 48 kHz stereo 256 kb/s, −16.1 LUFS
  integrated, ≈ 131 MB. tools/check.js: all checks pass (100 gap-free shots,
  frame count, duration, audio in sync with the voice track at 0 ms offset,
  digital silence from F17940).
- A 720p preview (every 3rd frame) was rendered and watched first
  (`npm run preview`, 11 min).
