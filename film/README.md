# Frame by Frame: A Written Movie

A ten-minute film that was not shot and not generated. It was written: as
code running in a browser. It tells the story of how it was made.

- 1920×1080, 30 fps, exactly 18000 frames (10:00), H.264 + AAC 48 kHz
- 100 shots: `shots/001.html` … `shots/100.html` — each one a standalone
  animation (CSS keyframes, Web Animations, custom properties, canvas)
- every moment is a web page: `shots/033.html?f=120` shows exactly frame 120
  of shot 033; without the parameter the shot plays (and loops)
- music computed from waves (`audio/music.js`), sound effects too
  (`audio/sfx.js`), voice by an offline TTS (Piper), English
- companion character: **Blink**, an orange cursor block with two pixel eyes

## Quick start

```bash
npm install                 # Playwright (uses an installed Chromium)
open index.html             # all 100 shots as tiles; click to play
npm run shot -- 033         # record one shot   -> render/segments/033.mp4
npm run preview             # 720p, every 3rd frame -> render/preview.mp4
npm run film                # full 1080p/30 render  -> frame-by-frame.mp4
```

Other scripts: `npm run timeline` (validate timeline.json and publish it to
the shots), `npm run voice` (synthesise the narration), `npm run music`
(render audio/music.wav), `npm run stills -- 33` (review contact sheet),
`npm run check` (final checks with ffprobe).

Requirements: Node 18+, ffmpeg with libx264, Python 3 with `piper-tts` for
the voice (models are fetched from the Piper GitHub release on first run).

The large audio stems are not in the project ZIP (file transfers are limited
to 30 MiB); they are computed, so they come back bit for bit:
`npm run music` recreates `audio/music.wav` in ~16 s, `node audio/sfx.js`
recreates `audio/sfx.wav`, `npm run voice` rebuilds `voice/voice.wav` from
the voice lines in `voice/lines/` (which are included).

## How it works

```
timeline.json ──tools/timeline.js──> lib/timeline.js ──> shots/NNN.html
                                                           │  lib/clock.js: controlled time
                                    record.js ─────────────┤  __setFrame(f) → screenshot
                                    (3 browsers)           └─> ffmpeg stdin → render/segments/NNN.mp4
voice/voice.js (Piper) ─> voice/lines/*.wav ─> voice/voice.wav ─┐
audio/music.js ─> audio/music.wav ───── ducked under voice ─────┼─ build.js ─> frame-by-frame.mp4
audio/sfx.js (cues from the shots) ─> audio/sfx.wav ────────────┘   (concat, mix, −16 LUFS, mux)
```

- **timeline.json** is the single source of truth: 16 scenes, 100 shots with
  their frames and ideas, the live code curves, every narration line with its
  start frame and spoken length, the music sections and the sound cues.
- **lib/clock.js** pauses every animation and sets its time per frame, and
  replaces `performance.now`, `Date.now`, `requestAnimationFrame`.
  `Math.random` is disabled — randomness is `seeded(42)`.
- **lib/livecode.js**: the live code lines. The number is written once as a
  CSS custom property on Blink; Blink draws with it and the digits are read
  back from it — they can never disagree.
- **record.js**: shots in parallel (CPU cores − 1 browsers), every frame is a
  DevTools screenshot piped into ffmpeg — no frame is stored on disk.
- **build.js**: joins the segments without re-encoding, mixes music (ducked
  by a side-chain compressor keyed on the voice), sound effects and voice,
  normalises to −16 LUFS, silence from F17940, muxes, verifies.

## Folders

```
shots/     100 shot files              lib/     shared CSS/JS
audio/     music.js, sfx.js            voice/   voice.js, tts.py, script.json, script.srt, lines/
tools/     timeline, stills, review, determinism, collect, sources, voicedata, envelope, brief, check
fixes/     bugs found in review: before/after files and stills
render/    segments, stills, previews (not in git)
```

See DECISIONS.md for every choice and fallback, FIXES.md for the bugs found
in review, SHOT_GUIDE.md for how a shot is written.
