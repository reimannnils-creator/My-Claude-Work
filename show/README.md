# Claude, Explained: A Written Movie

A ten-minute film that was not shot and not generated. It was written: as code running in a browser. It
explains Claude (the apps, the models, the effort dial, Claude Code, Claude Design, and what used to be Cowork)
and is hosted by a small orange robot that the narrator calls "Claude".

- `claude-explained.mp4`: 1920×1080, exactly 40 fps, 24000 frames = exactly 10:00.000, H.264 (yuv420p) + AAC 48 kHz
- 100 shots: `shots/001.html` … `shots/100.html` — each one a standalone animation (CSS keyframes, Web
  Animations, custom properties, canvas); 13 scenes
- every moment is a web page: `shots/033.html?f=120` shows exactly local frame 120 of shot 033; without the
  parameter the shot plays (and loops)
- the music is computed from math (`audio/music.js`), the sound effects too (`audio/sfx.js`), the voice is an
  offline text-to-speech (Piper), everything on screen and spoken is English
- facts as of October 2026; no logos, no prices, no benchmarks

## Quick start

```bash
npm install                 # Playwright (uses an installed Chromium; never run `playwright install`)
npm run timeline            # plan.js + narration.js -> timeline.json, lib/timeline.js, lib/credits.js, sources, voice data
npm run voice               # synthesise the narration (Piper, models are fetched on first run) -> voice/voice.wav
open index.html             # all 100 shots as tiles; click to play
npm run shot -- 033         # record one shot   -> render/segments/033.mp4
npm run preview             # 720p, every 4th frame -> render/preview.mp4
npm run film                # full 1080p/40 fps render -> claude-explained.mp4
```

Other scripts: `npm run music` (render audio/music.wav), `node tools/stills.js 33` (review contact sheet of a
shot), `node tools/review.js 30-42` (review sheets), `node tools/determinism.js 33 120` (a frame must be identical
whether played through or opened directly), `npm run check` (final checks with ffprobe).

Requirements: Node 18+, ffmpeg with libx264 (system ffmpeg), Python 3 with `piper-tts` for the voice (models are
fetched from the Piper GitHub release `rhasspy/piper` tag `v0.0.2` on first run).

The large generated files are not in the repository or the project ZIP: `audio/*.wav`, `voice/voice.wav`,
`voice/models/`, `render/`. They are computed, so they come back bit for bit: `npm run music` recreates
`audio/music.wav` in ~16 s, `node audio/sfx.js` recreates `audio/sfx.wav`, `npm run voice` rebuilds the voice.

## How it works

```
tools/plan.js + tools/narration.js + voice/durations.json
        │  tools/make-timeline.js
        ▼
   timeline.json ──tools/timeline.js──> lib/timeline.js ──> shots/NNN.html
                                                              │  lib/clock.js: controlled time
                                          record.js ──────────┤  __setFrame(f) → screenshot
                                          (3 browsers)        └─> ffmpeg stdin → render/segments/NNN.mp4
voice/voice.js (Piper) ─> voice/lines/*.wav ─> voice/voice.wav ─┐
audio/music.js ─> audio/music.wav ───── ducked under voice ─────┼─ build.js ─> claude-explained.mp4
audio/sfx.js (cues from the shots) ─> audio/sfx.wav ────────────┘   (concat, mix, −16 LUFS, mux)
```

- **timeline.json** is the single source of truth: scenes, 100 shots with their frames and ideas, the live code
  curves, every narration line with its start frame and spoken length, the music sections and the sound cues.
- **lib/clock.js** pauses every animation and sets its time per frame, and replaces `performance.now`,
  `Date.now`, `requestAnimationFrame`. `Math.random` is disabled — randomness is `seeded(42)`.
- **lib/livecode.js**: the live code lines. The number is written once as a CSS custom property on the element
  that is drawn with it; the digits are read back from it — they can never disagree.
- **lib/robot.css / robot.js**: the robot, driven by registered custom properties (`--x --y --sx --sy --rot --op
  --r --size --eo --lx --ly --ant …`).
- **record.js**: shots in parallel (CPU cores − 1 browsers), every frame is a DevTools screenshot piped into
  ffmpeg — no frame is stored on disk.
- **build.js**: joins the segments without re-encoding, mixes music (ducked by a side-chain compressor keyed on
  the voice), sound effects and voice, normalises to −16 LUFS, silence from F23921, muxes, verifies.

## Folders

```
shots/     100 shot files              lib/     shared CSS/JS (clock, robot, livecode, subs, ui, ...)
audio/     music.js, sfx.js            voice/   voice.js, tts.py, script.json, script.srt, lines/
tools/     plan, narration, timeline, stills, review, determinism, collect, sources, voicedata, check
fixes/     bugs found in review: before/after files and stills (the "before" files still run)
render/    segments, stills, previews (not in git)
```

See DECISIONS.md for every choice and fallback, FIXES.md for the bugs found in review (and the one that is told
in scene 12), SHOT_GUIDE.md for how a shot is written.
