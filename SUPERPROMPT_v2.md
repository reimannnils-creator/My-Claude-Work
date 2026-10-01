# Project: "Claude, Explained: A Written Movie"

This film is not shot and not generated. It is written: as code running in a browser. It explains Claude (the apps, the models, the effort dial, Claude Code, Claude Design, and what used to be Cowork) and is hosted by a small orange robot that the narrator voice calls "Claude".

Work fully autonomously until the final MP4 exists and has been delivered. Do not ask questions. Make sensible decisions and document them in DECISIONS.md. Do everything yourself in this environment: building, testing, recording, music, voice, final render. Never hand work back to the user. Your chat replies and your final summary are in German (account preference). EVERYTHING IN THE FILM is English.

## 0. Head start (reuse the previous film's toolchain)
The repo `reimannnils-creator/my-claude-work` (branch `claude/wonderful-pascal-0eyt8y`) holds a complete, working toolchain from the previous film ("Frame by Frame", 30 fps, 18,000 frames, 100 shots) in `film/`: `lib/`, `record.js`, `build.js`, `tools/`, `voice/`, `audio/`, `SHOT_GUIDE.md`, `DECISIONS.md`, `FIXES.md`. Fetch it WITHOUT switching branches (your own branch stays clean):
`git fetch origin claude/wonderful-pascal-0eyt8y && mkdir -p /tmp/old && git archive FETCH_HEAD film | tar -x -C /tmp/old && cp -r /tmp/old/film show`
Then read `show/SHOT_GUIDE.md`, `DECISIONS.md` and `FIXES.md` first, run `npm install` in `show/` (Playwright is pinned to 1.56.1; do not download browsers), and adapt: 40 fps, 120 BPM, 24,000 frames, the new robot (replace Blink), a new timeline, a new shot list. Delete the old shots, fixes and voice lines. Grep for every hard-coded 30, 18000, 17940, 90, 1000/30 and 33.33 and derive them all from timeline.json (fps, frames, bpm). If the fetch fails, rebuild the toolchain from sections 1-6 and use the lessons in section 9.

## 1. Specs
- Output `claude-explained.mp4`: 1920×1080, exactly 40 fps (constant), H.264 (yuv420p) + AAC 48 kHz, exactly 24,000 frames = exactly 10:00.000.
- Everything on screen is HTML/CSS/JS rendered in a browser. No image or video generation, no stock assets, no web fonts (system monospace only). Music is computed from math, voice is offline AI text-to-speech.
- The whole film is English: narration, subtitles, on-screen text.
- No brand logos or marks of any company (Anthropic, Apple, Google, Microsoft, Slack, ...). Product names appear only as plain text. Devices are abstract CSS outlines (a rounded rectangle is a tablet). No prices, benchmarks or performance numbers anywhere. Put "Facts as of October 2026" on the title card and the outro.
- Style: terminal aesthetic, background #0d0d0d, text phosphor grey #d8d8d0, exactly ONE accent colour: orange #ff7a1a. System monospace font. Calm, precise, lots of negative space. Motion always eased, never linear (unless intentional, e.g. counters). A muted red/green is allowed only for a bug marker and a check mark in scene 12.
- Timing: 40 fps, 120 BPM = 20 frames per beat, 80 frames per bar, 24,000 frames = 1,200 beats = 300 bars. Scene changes land on beats.

## 2. Core principle: 100 shot files with real animations
- EXACTLY 100 shots: `shots/001.html` ... `shots/100.html`. Each is a complete, standalone animation that plays in a normal browser (CSS @keyframes, CSS custom properties, Web Animations API, canvas). One movement = keyframes + easing, never 100 hand-computed states.
- Shot length is a multiple of 20 frames (1 beat), minimum 80, average 240. The shots of a scene add up exactly to the scene's frame count. `timeline.json` is the single source of truth: scenes, shots, frames, live-code curves, narration lines with start frames, music sections, sound cues. It must hold exactly 100 gap-free shots.
- Every shot has its own visual idea (framing, perspective, composition, motion). No two consecutive shots look alike. Transitions (cut, wipe, zoom, match cut via the robot) are animated inside the shots. Shared parts live in `lib/`.
- `Math.random` is forbidden; use seeded randomness (`seeded(42)`). Every render is identical.
- Frame numbers: film frames are 1-based (F1..F24000); inside a shot, local frames are 0-based.

## 2b. The design bar ("cool code design")
Every shot must look designed, not generated. Hold these rules:
- One grid and one type scale for the whole film (for example a 40 px grid; sizes 20 / 28 / 44 / 72 / 120 px). At most two type sizes per shot besides the live code line. Margins at least 80 px. No dashboards of tiny text; if it needs a magnifier, simplify it.
- At least a third of the shots use real depth: 3D perspective, parallax layers, a camera push, tilt or orbit built from CSS 3D transforms. The rest use confident flat graphics, wipes (`clip-path`), and match cuts.
- One motion language: entrances ease-out, travel ease-in-out, the robot with anticipation, overshoot and follow-through; staggers land on the beat (every 20 frames or a division of it).
- Show code as design: real CSS, real file names, real keyframes where it helps the point (e.g. the dial's `rotate` value). Prefer one big idea per shot over many small ones.
- Let it breathe: at least 90 seconds of the film have no narration (music and picture only).

## 3. Recording (controlled clock, never real time)
- Headless Chromium via Playwright (pre-installed under /opt/pw-browsers; do not run `playwright install`). A clock library pauses all animations and sets the time exactly per frame (`document.getAnimations().forEach(a => a.currentTime = ms)`), and replaces `performance.now`, `Date.now`, `requestAnimationFrame`.
- Screenshots go through the DevTools protocol (JPEG, quality ~94) straight into ffmpeg's stdin. Never store 24,000 PNGs. Browsers in parallel = CPU cores minus 1, one H.264 segment per shot, joined losslessly with ffmpeg concat.
- Every moment stays individually accessible: `shots/033.html?f=120` shows exactly local frame 120 as a still; without the parameter the shot plays normally. An overview `index.html` shows all 100 shots as tiles; a click plays the shot.
- Check the environment first and log in DECISIONS.md which option was used for each tool: browser (Playwright Chromium), ffmpeg (system ffmpeg via apt; the Playwright one has no H.264 encoder), TTS (section 6), fonts (DejaVu Sans Mono or Liberation Mono). Measure render speed on one heavy shot first; optimise before ever lowering resolution or frame rate.

## 4. The live code rule (central)
From time to time a single real line of code appears large on screen: 10-20 characters, preferably CSS, on the left; the robot large on the right.
- It types itself in (1 character per 2 frames) and stays for at least 60 frames.
- The number in it is orange (`font-variant-numeric: tabular-nums` so it does not jitter) and animates live.
- The line and the robot are rendered from THE SAME CSS custom property: the value is written once on the robot, the robot is drawn with it, and the digits on screen are read back from it (`getComputedStyle`). The number is always exactly the value the robot is drawn with in that frame.
- The line appears verbatim in that shot's file. No pseudo-lines. Every line visibly drives a movement.
- Plan every line precisely (start value, end value, frames, easing) in `timeline.json`.

## 5. The robot
An original character. NOT the Claude Code mascot, not any existing character or logo.
- Small orange (#ff7a1a) rounded box body (1:1 base shape, `border-radius: 24px` at 360 px size), two bright pixel eyes, a short antenna with a softly glowing tip, two stub feet. No arms: he presses things by hopping onto or bumping into them.
- He can: blink, hop, squash & stretch, tilt, look around, split into copies and merge again, shrink into a terminal cursor.
- Everything is driven by CSS custom properties defined in one stylesheet (`--x --y --sx --sy --rot --op --r --size --eo` (eye open) `--lx --ly` (look) `--ant` (antenna tilt)), registered with `@property` so keyframes interpolate them.
- He accompanies the whole film and has his own short spoken lines.

## 6. Narration, voice, music
**Narration (English).** Short sentences (max ~12 words), calm, honest, a bit of humour. The narrator addresses the robot as "Claude" and sometimes gives him tasks ("Claude, switch to Opus 5.5."). The robot answers in one or two words and plays a switching animation. Make the naming joke once (the robot is named after the thing he explains) and move on. Focus on what each thing is FOR. Spoken numbers match the screen. Every line has a fixed start frame in timeline.json and fits inside its scene. Subtle subtitles run at the bottom and snap in exactly on the start frame (the bottom band stays free of content).
Honest beat in scene 4 (must be said): in this film the robot flips the switches himself; in a real chat YOU click the model menu next to the send button.
Guide lines (improve freely): "This is Claude. He's small. He's orange." / "Claude lives in many places." / "Claude, switch to Haiku. We're sorting filenames." / "Claude, switch to Opus 5.5. The bug is subtle." / "Effort is a dial." / "Start with the defaults, then turn the dials." / "Since September 2026, Cowork is just Claude." / "This film is 100 web pages. The voice is synthetic. The music is math. It needed a human with an idea." / robot, last line: "So... what will you ask?"

**Narration skeleton (one spine per scene; write the real lines yourself, 3-6 per scene).** 1 Wake-up and the naming joke. 2 "Claude lives in many places." 3 "Same Claude, same conversations, on every screen." 4 "Next to the send button sits the model menu." + the honest beat. 5 "Different jobs, different models." (four switch tasks) 6 "Effort is a dial." 7 "Thinking is separate. Change anything, any time." 8 "Claude Code: one engine, many windows." 9 "Design, in the conversation." 10 "Cowork is just Claude now." 11 "Your turn: pick the model." 12 "How this was made, and what is still human." 13 "So... what will you ask?"

**Pronunciation (TTS).** Keep the subtitle text as written, but feed the TTS a spoken form via a `say` map in the script: "Opus 5.5" -> "Opus five point five", "Sonnet 5.5" -> "Sonnet five point five", "Fable 5.1" -> "Fable five point one", "Haiku 4.5" -> "Haiku four point five", "Mythos 5.1" -> "Mythos five point one", "xhigh" -> "extra high", "CSS" -> "C S S", "IDE" -> "I D E", "JetBrains" -> "Jet Brains", "VS Code" -> "V S Code", "MCP" -> "M C P". Listen-check by inspecting phonemes (`voice.phonemize`) for every product name.

**Voice.** Narrator: Piper with an English voice (`en_US ryan high`). Robot: `ryan medium`, pitched up ~3 semitones with tempo preserved. Hugging Face is blocked here; the Piper voice tarballs from the GitHub release `rhasspy/piper` tag `v0.0.2` work. Fallback: espeak-ng; if no TTS works at all, burn in the subtitles and say clearly in the summary that the voice track is missing. If a line does not fit its window, shorten the text, never speed it up. Write `voice/script.json` and `script.srt`.

**Music (`audio/music.js`).** Computed directly from formulas to a 48 kHz WAV: root 110 Hz, just-intonation ratios (3/2, 5/4, 2/1, 7/4 ...), sine/triangle/square/sawtooth, envelopes, LFOs, filtered noise for percussion. Stateless `Music.sample(t)`, so waves drawn on screen can come from the very same formulas. Every scene has an audibly distinct character (timbre, rhythm, density): quiet drone for the wake-up, a pulse from the map scene, a clearly new sound per model in scene 5, more voices as the effort dial turns up in scene 6, a fast arpeggio for the quiz, and a fade-out on the 110 Hz root at the end. Sound effects also from waves (switch flip = click + low thump, hop = square wave with falling pitch, landing = low sine impulse, typing = short noise bursts). Duck the music under the voice automatically (side-chain), loudness about -16 LUFS, digital silence from F23921 (the last 2 seconds).

## 7. Fact sheet (verified on official Anthropic pages, 2026-10-01)
Say nothing about the products beyond this sheet. If you have web tools, check claude.com, support.claude.com and code.claude.com before you rely on a detail; if you cannot check, stay inside the sheet.

**Where Claude lives**
- The Claude app: web (claude.ai), desktop app (macOS; Windows x64 and arm64; Linux in beta for Ubuntu and Debian), iOS and Android. The iPad runs the iOS app "Claude by Anthropic" (iPadOS 18 or newer); do not invent iPad-only features. Conversations, projects, memory and settings sync across devices.
- Also: a Chrome extension; Slack; Excel, PowerPoint, Word, Outlook; and the Claude API for developers.
- In the chat: the model menu next to the send button (model, "Effort", thinking), memory, projects, artifacts.
- **Claude Code**: one engine on every surface (CLAUDE.md, settings and MCP servers work everywhere): terminal (CLI), VS Code (also Cursor), JetBrains, the desktop app (the "Code" tab), the web (claude.ai/code), the mobile app. Hand-off between surfaces: Remote Control, Dispatch, `claude --teleport`, `/desktop`. Automation: Routines (run in the cloud, even when your computer is off), desktop scheduled tasks, `/loop`, GitHub Actions, GitLab CI, Slack (@Claude). The Agent SDK builds custom agents. `/model` switches the model in Claude Code.
- **Claude Design** (Anthropic Labs, research preview since 17 April 2026 on Pro, Max, Team, Enterprise): prototypes, slides, one-pagers; refine them in conversation; export to PPTX, PDF or HTML; hand off to Claude Code. Since 16 September 2026 it works inside any conversation (beta, paid plans). Claude Docs and Claude Slides launched the same day.
- **What used to be Cowork**: there is NO new product name. Cowork (research preview 12 January 2026; web and mobile 7 July 2026) was merged with chat into one Claude on 16 September 2026; the brand is meant to disappear. Hand over a task and it keeps working in the background, even with the laptop closed; recurring work; connectors; skills. Claude decides what a task needs. Rollout: Pro and Max first, more plans later.

**The models (what they are for)**
- **Haiku 4.5**: the only Haiku. The smallest, lowest-cost, fastest class: high-volume, latency-sensitive and helper jobs.
- **Sonnet 5.5**: the versatile everyday model: fast and capable for daily work, coding, agents and business tasks; best when a task can be described precisely.
- **Opus 5.5**: deeper reasoning for demanding work: subtle bugs, unfamiliar domains, architecture decisions.
- **Fable 5.1**: the most capable widely available model: the hardest, longest-running work (long agent runs, coding) when Opus struggles; it takes longer.
- **Mythos 5.1**: not selectable; only for selected organisations in Project Glasswing.
- Older models (Opus 5, Sonnet 5, Fable 5, Opus 4.x, Sonnet 4.6) sit under "More models".

**Effort and thinking**
- Menu: click the model name next to the send button, then "Effort". Levels: Low, Medium (routine work, stretches your usage), High (the recommended default for most models), Extra high (long coding and agentic tasks), Max (deepest reasoning). More effort means more thorough, slower, and the usage limit is reached sooner.
- Thinking is a separate setting. On Sonnet 5.5, Opus 5.5, Fable 5.1 and Opus 5 it cannot be turned off; on other models there is an "Extended" toggle.
- Model, effort and thinking can be changed at any point in a conversation; the change applies from the next reply.
- Anthropic's own rule of thumb: start with the defaults, then reach for the dials. Raise effort when Claude skipped files, did not run tests or quit multi-step work early. Pick a larger model when Claude had all the context and still got it wrong.

## 8. Structure: 13 scenes, 100 shots (24,000 frames)
| # | Frames | Time | Shots | Content and visual idea |
|---|---|---|---|---|
| 1 | 1-1,200 | 0:00-0:30 | 001-005 | Black. A terminal cursor blinks, grows an antenna and eyes: the robot wakes. "This is Claude." Title card "Claude, Explained: A Written Movie", "Facts as of October 2026". The naming joke. |
| 2 | 1,201-2,800 | 0:30-1:10 | 006-012 | The map: "Claude lives in many places." Abstract device and window outlines (phone, tablet, laptop, browser, terminal, IDE) around the robot, linked by sync lines; each lights up as it is named; the robot hops from one to the next. |
| 3 | 2,801-5,200 | 1:10-2:10 | 013-022 | The chat app: web, desktop (macOS, Windows, Linux beta), phone, iPad (same app as the iPhone), Android. Same conversations, projects, memory everywhere. |
| 4 | 5,201-6,800 | 2:10-2:50 | 023-029 | The model menu next to the send button: model, effort, thinking. First switch task. The honest beat (he flips it; you click). |
| 5 | 6,801-10,000 | 2:50-4:10 | 030-042 | The model family. A tiny scene per model with its own look, sound and robot mood; the narrator gives switch tasks (Haiku: sort filenames; Sonnet 5.5: everyday work; Opus 5.5: the subtle bug; Fable 5.1: the longest, hardest job). Mythos in one line. Message: the right size, not always the biggest. |
| 6 | 10,001-12,400 | 4:10-5:10 | 043-052 | Effort: a dial with five detents (Low, Medium, High, Extra high, Max). More effort = more thorough, slower, limit sooner. High is the default. The robot's eyes and the music grow with the level. |
| 7 | 12,401-13,600 | 5:10-5:40 | 053-057 | Thinking, and changing anything mid-conversation (applies from the next reply). Start with defaults, then turn the dials. |
| 8 | 13,601-16,000 | 5:40-6:40 | 058-067 | Claude Code: terminal, VS Code, JetBrains, desktop "Code" tab, web, mobile. One engine, many windows. Hand-off between them; Routines. |
| 9 | 16,001-17,600 | 6:40-7:20 | 068-074 | Claude Design, Docs and Slides: a prototype, a deck and a one-pager grow in the conversation; exports; hand-off to Claude Code. |
| 10 | 17,601-19,600 | 7:20-8:10 | 075-082 | What used to be Cowork: since 16 September 2026 simply Claude. Hand over a task, close the laptop, it keeps going. Recurring tasks, connectors, skills. |
| 11 | 19,601-21,600 | 8:10-9:00 | 083-090 | Switch quiz montage, six tasks (rules of thumb, not measurements): "Rename 200 files" -> Haiku 4.5 or Sonnet 5.5, Low. "Draft a customer email" -> Sonnet 5.5, Medium. "Find a subtle race condition" -> Opus 5.5, High. "Plan a week-long refactor, long autonomous run" -> Fable 5.1, Extra high. "Slides for Monday" -> Claude Design / Slides in the conversation. "A report every night while I'm away" -> hand it over (Routines in Claude Code, or just ask Claude). Tasks fly in, the robot picks, the narrator rates; the rule of thumb stays on screen. |
| 12 | 21,601-23,200 | 9:00-9:40 | 091-097 | How this film was made: 100 HTML files, every frame a web page, a clock set by hand at 40 fps. Show ONE real bug from your own test render, marked red, with the real fix line, re-rendered, green. Honesty: the voice is synthetic, the music is math, it needed a human with an idea. |
| 13 | 23,201-24,000 | 9:40-10:00 | 098-100 | The robot shrinks back into the cursor at the prompt. "So... what will you ask?" The terminal shows `Frame 24000 / 24000`. Silence from F23921. |

**Live code plan** (adapt freely, each line must visibly drive a movement; plan every curve in timeline.json):
- Scene 3: `translate:640px 0;` 0 -> 640. A conversation card slides from phone to desktop and the robot rides it.
- Scene 4: `rotate:-30deg;` -30 -> 30. The menu's switch lever flips.
- Scene 5: `translate:0 -240px;` 0 -> -240 in three eased hops up four steps (Haiku, Sonnet, Opus, Fable).
- Scene 6: `rotate:135deg;` the dial sweeps 0 -> 270 over five detents; the number follows.
- Scene 7: `scale:1.4;` 1 -> 1.4 -> 1. A thought bubble grows and settles.
- Scene 8: `left:1200px;` 0 -> 1200 across four windows (terminal, VS Code, desktop, web).
- Scene 9: `column-gap:24px;` 24 -> 96 -> 24. A design slider moves his eyes apart and back.
- Scene 10: `rotate:-80deg;` 0 -> -80. A laptop lid closes while the robot keeps working.
- Scene 12: the real fix line from your own bug log (10-20 characters).
- Scene 13: `opacity:1;` 1 -> 0 as he shrinks into the cursor.

## 9. Lessons from the previous production (they cost hours; use them)
1. Pause every animation from the moment it is created: wrap `Element.prototype.animate` to call `pause()` and add `* { animation-play-state: paused !important }`. Otherwise animations that already started on the compositor ignore later seeks and the recording shows stale frames.
2. Launch every capture browser with `--disable-partial-raster --disable-accelerated-2d-canvas --force-color-profile=srgb --font-render-hinting=none --disable-lcd-text`. Without them, frames differ slightly depending on how they were reached.
3. Web Animations need camelCase property names (`borderColor`); hyphenated names are silently ignored. Keyframe offsets must be non-decreasing or the call throws and every later animation in the shot silently stops. Two animations on the same property of one element: the later one wins for the whole shot, so merge the keys.
4. Animate numbers with `@property`-registered custom properties and read them back with `getComputedStyle` (that is how the live code number equals the drawing).
5. The fake `requestAnimationFrame` breaks Playwright's default `waitForFunction`; poll by interval (`{ polling: 50 }`) and give still-mode pages the real rAF back.
6. Canvas: call `ctx.reset()` every frame (`clearRect` leaves line cap, dash and other state behind, so a played-through frame differs from a directly opened one).
7. Miniature pages (iframes) inside shots: wait for each to report ready, never nest miniatures inside miniatures, and avoid shots with ~100 live iframes (they render at ~0.3 frames/s). Do not scale a layer that contains the robot (it blurs him).
8. ffmpeg's soxr resampler hangs after `atempo`; use `aresample=48000:filter_size=64`.
9. Speed: about 10 frames/s per browser at 1080p. 24,000 frames take roughly 35-45 minutes on 4 cores with 3 browsers; plan for it and run the final render in the background.
10. Verify audio sync by cross-correlating the film's audio envelope with the voice track (expect 0 ms offset), check the silent tail is digital silence, and measure loudness per scene.
11. The tool that sends files to the user is limited to 30 MiB per file: split the MP4 into parts of at most 29 MiB (`split -b 29M`) plus a `JOIN.txt` with the join command and a SHA-256, and send a project ZIP without regenerable files (big WAVs, models, node_modules, render/).
12. Parallel builder sub-agents work well when each gets the same SHOT_GUIDE, a per-scene brief generated from timeline.json, and FIXED handoff states between scenes (the last frame of one scene = the first frame of the next). Review everything again centrally; builders miss things.

## 10. Workflow and review loop (mandatory)
1. Check the environment, then build the foundation: lib/, clock, record.js, timeline.json (generated from section 8), index.html, a validator for the timeline (100 gap-free shots, every length a multiple of 20, scenes add up to 24,000).
2. Write the narration script and synthesise the voice early; time pictures to the spoken words (a per-frame loudness envelope of each line helps).
3. Build scene 5 (shots 030-042) completely as the reference. Record and review it. Only when it is right, build the rest, in parallel with 5-6 builder sub-agents.
4. After every shot: stills at 0 %, ~33 %, ~66 % and 100 %, and check overlaps, clipped text, the robot colliding with text, live-code number vs image, readability (nothing under ~20 px), subtitle band free, hard jumps from the previous shot, page errors. Fix, then check again. Log every real bug in FIXES.md with before/after (keep the "before" file); the clearest one becomes scene 12.
5. Generate the audio (music, sound cues collected from the shots, voice), mix and master.
6. Preview render of the whole film (720p, every 4th frame), watch it, fix.
7. Final render in 1080p/40 fps, build the MP4.
8. Final check with ffprobe: exactly 24,000 frames, 40 fps, 10:00.000, audio in sync, silence from F23921. Look at frames around every scene change and every voice-line start. `timeline.json` must contain exactly 100 gap-free shots.
9. Commit and push regularly to your own branch.

## 11. Deliverables
- `claude-explained.mp4` (final, 1080p, 40 fps, 10:00), delivered to the user as files (see lesson 11 for the size limit).
- The complete project as a ZIP: shots/, lib/, audio/, voice/, tools/, timeline.json, record.js, build.js, index.html, package.json (`npm run preview`, `npm run film`, `npm run shot -- 033`, `npm run voice`), README.md, DECISIONS.md, FIXES.md.
- A short summary in German: what works, what is missing, which decisions were made, which tools and fallbacks were used, render time per shot and in total.

## 12. Acceptance checklist (all must be true before you deliver)
- `claude-explained.mp4`: 1920×1080, 40/1 fps, 24,000 frames, 600.000 s, H.264 yuv420p, AAC 48 kHz, about -16 LUFS, digital silence from F23921.
- `timeline.json`: exactly 100 gap-free shots, each a multiple of 20 frames (min 80), 13 scenes that add up to 24,000.
- Every live-code line: verbatim in its shot file, number = value the robot is drawn with, at least 60 frames on screen, types at 2 frames per character.
- Every narration line fits its window; every product name was phoneme-checked; nothing is said or shown beyond the fact sheet; no prices, benchmarks, logos or marks.
- A frame played through equals the same frame opened with `?f=` (determinism check on every shot type); two recordings of the same shot are bit-identical.
- Scene 12 shows a real bug from your own log with the real fix line.
- Everything delivered (video in parts if needed, project ZIP, German summary).
