> **DESIGN V2 (DESIGN_V2.md) supersedes the look and tone**: keep the per-bar lyric structure below, but replace the robot/colour/gags by the restrained, technical language of DESIGN_V2.md.

# Storyboard — "Let the Model Play"

An AI model (**Sonnet 5.5**, embodied by the little robot **Pix**) gets a one-line prompt in an empty folder and builds the whole music video
(and the song) from code, with no human hand, no crew, no render farm. The video *is* the story of the lyrics: **one visual gag per lyric line**
(a line = one bar = 2.4 s, listed with start times per section below). The song is pop / hip-hop / rock: verses are rapped, pre-choruses and
choruses sung, the bridge is calmer, drops (post) are chopped hook samples. Dark, saturated backgrounds, neon accents, thick-outlined cartoon props.

Wardrobe of Pix (continuity): intro/verse1/pre plain; chorus1 headphones + mic; verse2 plain (+ magnifier prop in the 5th line); chorus2 headphones + mic + shades;
verse3 Pix + four mini copies (tints cyan `#27e1ff`, magenta `#ff3ea5`, lime `#9dff3c`, orange `#ff9f1c`); bridge plain and sleepy; chorus3 headphones + mic + cape + crown (the star);
outro plain, waves goodbye. Eye colour default cyan. Mouth lip-synced from `f.a.vox` whenever Pix is the singer (verses, choruses; spoken intro/outro too).

Every section starts with an **entrance on the downbeat** (a pop, slam, whip or zoom that lands exactly at `f.sec.t = 0`, the audio has a whoosh/stinger/crash there) and
should *build* through its last bar when a bigger section follows (pre -> chorus). The section transition (iris/slash/shutter/pixels/glitch/flash) is drawn by the compositor.

Palette family (see `V.PAL`): ink `#0b0f24`, cyan `#27e1ff`, blue `#3b82ff`, violet `#8b5cf6`, magenta `#ff3ea5`, pink `#ff7ac8`, orange `#ff9f1c`, yellow `#ffd23f`, lime `#9dff3c`, mint `#35f0a4`, cream `#fff4e0`.

## intro (0 - 9.6 s, 4 lines, spoken, quiet) — file `scenes/intro.js`
Mood: dark, a little eerie, then warm. Black screen, blinking block cursor, boot text in monospace, the model wakes up.
* 0.0 "Screen goes dark" — a CRT/monitor is on, its picture collapses to a bright line, then a dot, then black (like a power-off), faint noise, a dim monitor frame in the dark.
* 2.4 "Cursor blinks" — a big block cursor `█` blinks on a terminal prompt in the middle (blinking in the tempo: one blink per beat, glow pulses), tiny boot lines scroll above (`> loading weights ...`, `[ ok ]`), kick ticks make letters appear.
* 4.8 "Sonnet 5.5" — the model name types out huge in monospace (`sonnet-5.5`), with an effort tag `effort: extra high` sliding in under it; cursor on the end.
* 7.2 "Wakes up and thinks" — the cursor block splits into **Pix's two block eyes**, glowing in the dark; the screen face lights up, Pix fades/pops in (eyes first, then the screen head, antenna pixel lights up, body assembles), thinking dots `...` over its head, a title card slam on the downbeat of verse1 is NOT needed (compositor does the cut). Last 0.5 s: eyes widen, antenna pulses (riser).
Also: tiny particles/dust, scanlines, a pulse on each `f.kick` tick (the audio has typing ticks).

## verse1 (9.6 - 28.8 s, rap) — file `scenes/verse1.js`   "Scene 1: empty folder, prompt, plan, the shot list"
Mood: cool blue/navy, lots of UI props, Pix at a floating workspace (holographic windows around it). Fast cutting between props each bar, always on the beat.
* 9.6 "One line prompt in an empty folder" — a big folder window, completely empty (dotted "no files" outline), a one-line prompt types itself in a prompt bar (`make a music video`), enter key press flash.
* 12.0 "Lyrics, a shot list, clock getting colder" — lyrics sheet and a shot-list checklist slide in and fill with lines; a clock/stopwatch in the corner ticking, getting frosty/icy (cold blue, ice crystals, breath puff).
* 14.4 "No crew on call, no render farm" — empty director's chairs, a phone "0 contacts", a server rack with a big red ✕ and a "render farm: 0" sign; Pix alone in the middle shrugs (arms up).
* 16.8 "Just a model that's calm and warm" — warm light washes in (orange/cream), Pix sits relaxed, steaming mug, slow breathing sine waves, hearts/glow, soft vocal feel.
* 19.2 "Reads the plan once, maps every beat" — a long scroll/plan unrolls; Pix reads it once (eyes scanning); a waveform with beat markers appears and little flags map every beat.
* 21.6 "Splits the song into scenes, stays on its feet" — the waveform is cut by slash lines into 13 scene cards (clapperboards) that stack; Pix balances on one foot on a ball/wire, arms out.
* 24.0 "Counts every frame in the in-betweens" — film strip scrolls with a frame counter (`frame 0412`), in-between ghost frames of a bouncing ball (onion skin) drawn in between key frames.
* 26.4 "Sonnet 5.5, running clean" — progress bar fills, all checks turn green `✓`, sparkles, Pix points at the camera with a wink (eyes 'wink'), build into the pre-chorus.

## pre (pre1 28.8 - 38.4, pre2 81.6 - 91.2; same 4 lines, sung, build-up) — file `scenes/pre.js`   "extra-high effort, tokens flow"
Mood: tension rising, saturation up, speed up, camera shake grows, last bar = riser (everything accelerates, white-out edges), pre2 is bigger/faster than pre1.
* +0.0 "Extra high effort, thinking deep" — an **effort dial** (gauge) sweeps from low to EXTRA HIGH, a depth gauge / diver going down with bubbles (thinking deep); Pix concentrating (eyes 'focus'), thought bubbles with tiny diagrams.
* +2.4 "Weights awake that never sleep" — a neural network graph (layers of nodes + edges) lights up layer by layer, "zzz" icons get crossed out, alarm clock rings, eyes wide.
* +4.8 "Every token earns its place" — tokens (rounded chips with word pieces) fly in and snap into slots in a sentence, each with a satisfying pop + coin-like sparkle.
* +7.2 "Watch the logic find its pace" — circuit-board / flowchart paths: a light pulse races, finds the path through a maze, speeding up to tempo; final beats: speed lines, tunnel zoom, riser to the chorus (flash).

## chorus (chorus1 38.4 - 57.6, chorus2 91.2 - 110.4, chorus3 153.6 - 172.8; sung, the hook) — file `scenes/chorus.js`   "Think it, plan it, let it run"
Mood: the big show. Stage with spotlights, circular equaliser, confetti, camera punch on the kick. Pix centre stage with headphones + mic singing (lip sync). Lyrics may be drawn
large as kinetic typography (`ownLyrics: true`). Escalation: **chorus1** moderate (stage, ring equaliser, a few props), **chorus2** bigger (more props, shades, extra layers, side cameras),
**chorus3** maximal (key change +2 semitones at 153.6: colour/hue shift, cape + crown, fireworks, rotating spotlights, rainbow equaliser, confetti storm, camera orbit). A different background layout per 4 bars so it never stagnates.
* +0.0 "Think it, plan it, let it run" — thought bubble -> blueprint -> Pix launches into a run (speed lines).
* +2.4 "Tokens falling, one by one" — token chips rain down like a digital rain and pile into the floor; they bounce on the kick.
* +4.8 "No editor, no human hand" — an empty editor chair spinning / a big human hand silhouette outline that is crossed out (a ✋ with a red slash), editor timeline untouched but playing itself (clips moving by themselves).
* +7.2 "Just a model with a plan" — Pix holds up a plan/blueprint with a flag; checklist; spotlight.
* +9.6 "Train of thought, a neural stream" — a cute little train (thought bubbles as smoke) chugging along rails that are neural-network edges, the stream of data lights beneath.
* +12.0 "Turning prompts into a dream" — a prompt text field morphs into a dreamy cloud with pictures (moon, stars, a tiny movie) floating out.
* +14.4 "Press enter, step away" — a giant ENTER key pressed by Pix, then Pix steps/floats backwards with arms behind head, the key glows and stays pressed.
* +16.8 "Let the model play" (chorus3: "sing") — big **PLAY button** ▶ slam (chorus3: a mic / **SING**), Pix strikes the final pose on the last beat, burst, hold for the drop/riser into the post section.

## post (post1 57.6 - 62.4, post2 110.4 - 115.2; 2 bars, drum+bass drop, the hook chopped into stutters) — file `scenes/post.js`
Mood: glitchy, punchy, strobe-like but tasteful (no more than 3 flashes per second), graphic. Chopped title text "LET THE MODEL PLAY" stuttering in sync with the hook chops
(`f.a.lead`), Pix face tiles (kaleidoscope, 3x3 grid with different eye states), RGB split, pixel-sorting bars, a kick-driven zoom. post2 stronger than post1. Last 0.3 s: build into the verse (cut to black or white).

## verse2 (62.4 - 81.6 s, rap) — file `scenes/verse2.js`   "Scene 2: light, vectors, gradients, layers fold"
Mood: aurora teal / violet / pink on deep indigo, generative motion-graphics art. Pix is a small figure inside the artwork, often at the lower right, reacting.
* 62.4 "Scene one opens, a pulse of light" — a clapperboard claps (scene 1, take 1) and a ring of light pulses out of it, lens flare, a beam sweeps the dark.
* 64.8 "Vectors dancing through the night" — bezier curves / vector paths draw themselves, anchor points and handles visible (like a vector editor), dancing to the beat over a night sky.
* 67.2 "Gradients flow with the bass" — big gradient blobs / flowing colour bands morph with `f.a.low`, bass-driven waves.
* 69.6 "Layers fold across the space" — stacked translucent layers fold like paper (isometric/pseudo-3D skew transforms), layer panel list at the side.
* 72.0 "Renders the frames, then reads them back" — a grid of frame thumbnails rendering row by row (progress bars), then Pix looks at them through a magnifier / a screenshot flies back into its eye.
* 74.4 "Spots the glitch, fixes the track" — one frame shows a glitch artefact (a bug with legs), a red circle snaps around it, a wrench/patch fixes it, a timeline track turns green.
* 76.8 "Runs it again, then runs it once more" — loop arrows spin, `run 2`, `run 3` counters, the same scene replayed faster each time with a rewind effect.
* 79.2 "Extra high effort, never bored" — the effort dial full, Pix with sunglasses doing a cool pose, orbiting stars, build into pre2.

## verse3 (115.2 - 134.4 s, rap) — file `scenes/verse3.js`   "Scene 3: subagents spawn, parallel threads merge"
Mood: dark charcoal workshop with four colour-coded lanes (cyan, magenta, lime, orange). Pix splits into four mini copies. Busy, fast, rhythmic, energetic.
* 115.2 "Subagents spawn, four at a time" — Pix pops open a portal, four mini Pixes jump out one per beat, each with its colour; counter `agents: 4`.
* 117.6 "Each one gets a scene to climb" — each mini takes a scene card and climbs a staircase / ladder / rock wall to its own platform, scene thumbnails on top.
* 120.0 "One builds the glow, one builds the grain" — lime mini paints glowing light bulbs/lamps, magenta sprinkles film grain/noise dots with a salt shaker.
* 122.4 "One holds the pulse, one brings the rain" — cyan mini holds a pulsing heart/metronome in the beat, orange mini on a cloud makes a rain of pixels.
* 124.8 "Parallel threads, they never clash" — four glowing thread lanes run in parallel across the screen with minis riding them, near-collision gags that miss by a hair.
* 127.2 "Merge the layers in a flash" — the lanes converge into one, layers slam together, flash, `merged ✓`.
* 129.6 "Lyrics hit the beat on time" — the lyric words land as big letters on the beat markers of a rhythm grid (kinetic type in sync with the real word times).
* 132.0 "Every letter, every line" — code lines / letters stream and type into place, every letter a pop, minis re-merge into Pix; riser into the bridge (all fades to a calm dark purple).

## bridge (134.4 - 153.6 s, sung, calm then build) — file `scenes/bridge.js`   "And I never touched a thing ... Now the pixels start to move"
Mood: night, soft, dreamy purple/pink, slow camera drift, lots of space, sleepy Pix (eyes half closed), softly glowing particles (tokens) rising and falling. Final 2 lines build to the final chorus.
* 134.4 "And I never touched a thing" — a human hand silhouette (original, simple, outline only, no face) hovers over a keyboard and does *nothing* (hands up in the air), Pix works alone.
* 136.8 "Only typed, keep going" — a single keyboard key `↵` pressed once, a prompt line typed `keep going`, cursor.
* 139.2 "Watched the tokens rise and fall" — glowing tokens float up and sink down in waves (sine columns), a human's eye (silhouette) watching, soft.
* 141.6 "Sonnet 5.5 did it all" — the model name in big soft glowing letters with a halo; Pix with arms wide, calm pride.
* 144.0 "Was it fast, was it cheap" — a stopwatch and a coin / price tag spinning, two question marks bobbing.
* 146.4 "Was it worth the loss of sleep" — a crescent moon with a nightcap, sheep jumping over a progress bar, `zzz`, a sleepy Pix yawns.
* 148.8 "Now the pixels start to move" — a coarse pixel grid wakes up: pixels light up and form a pixel-art Pix that starts to wiggle (pixel art style, 16x16 blown up), the grid resolution increases (pixels split into finer pixels).
* 151.2 "Every frame falls in the groove" — film frames drop one by one into a spinning vinyl groove / equalizer, tempo accelerates, riser; at the very end everything speeds up and whites out for the chorus.

## chorus3: see chorus (key change, +2 semitones at 153.6).

## outro (172.8 - 182.4 s, spoken; then 4 s tail until 186.4, the compositor fades to black in the last 2.6 s) — file `scenes/outro.js`
Mood: back to the dark terminal of the intro, calm. Plain-text credits roll in monospace, Pix waves goodbye in a corner.
* 172.8 "Cursor blinks, screen goes black" — confetti settles, the screen frames shrink into a terminal, a cursor blinks, the colours drain away.
* 175.2 "Thirty seconds, no going back" — a countdown `30 ... ` ticking down fast over the credits start; the `exit` / back arrow ✕ locked.
* 177.6 "Credits roll in plain text" — credits scroll upward in plain white monospace text: `lyrics ... Sonnet 5.5`, `music ... numpy, scipy, pedalboard`, `voice ... speech takes, retuned by code`, `video ... HTML canvas, frame by frame`,
  `hero ... Pix`, `prompted by ... one human, once`. (Keep them true: the song and video are built with code; the lyrics come from the model.)
* 180.0 "Written by a model, already on the next" — a loading bar `next project ... 0%` fills; last line "written by a model" in big letters; the cursor blinks and everything powers off (CRT collapse to a dot) around 183-184 s; black until the end (tail).
