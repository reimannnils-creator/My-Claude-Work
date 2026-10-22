# DESIGN V2 — authoritative. Overrides README.md / STORYBOARD.md wherever they conflict.

The user rejected the first look: **"not so colourful, not so purple / vibe-coded, and not so toy-like / funny."**
The cartoon robot (Pix, now in `legacy/`), the neon/purple palette, thick outlines, hearts, mugs, confetti and gag props are gone.

## The new look: quiet, cinematic, technical (think: main-title sequence of a serious sci-fi film, a Swiss-style poster, a data visualisation)

* **Palette — strictly this** (`V.C`): `ink #08090b`, `graphite #121418`, `steel #1c1f25`, `line #343841`, `dim #7d838d`, `mute #a9adb5`, `paper #ecebe6`, `white`, and **one accent: signal orange `accent #ff5a1f`** (`accentDim #a8400f`).
  Backgrounds are near-black (use `f.pal.bg0/bg1`, a very subtle vertical gradient). Light is paper-white. The accent is an *event colour*: one hot element, a key word, a progress fill, a spark — usually <5 % of the pixels
  (choruses may go up to ~15 %). **No** purple, magenta, pink, cyan, green, yellow, blue neon. No rainbow equalisers, no colourful gradients, no hue-shifts. Glows are paper-white at low alpha (or accent for the one hot element).
  Old colour names in `V.C` (cyan, magenta, ...) are mapped to paper/accent only as a safety net: do not use them, write `V.C.paper`, `V.C.accent`, ... and no hard-coded hex colours outside the palette.
* **Shapes**: hairlines (1–2 px) in `line`/`dim`/`paper`; rectangles with small radius (<= 6 px); flat fills in graphite/steel; no thick cartoon outlines, no drop shadows, no emoji, no hearts, stars, sparkles, confetti,
  faces, characters or cute props (no mugs, poufs, cobwebs, tumbleweeds, sheep, nightcaps, sunglasses, crowns, capes, headphones...). Everything looks precise, engineered, adult. Humour, if any, is deadpan monospace text (`crew: 0`).
* **Typography is a main tool**: Inter 600–900 for display (uppercase with letter-spacing for labels), JetBrains Mono for code/data; big kinetic type in the choruses, small technical labels (coordinates, counters, units, timecodes) as texture.
  Layouts follow a visible grid with generous empty space, a few large elements instead of many small ones.
* **The hero is no longer a robot but the model's *presence*: `V.Presence`** (`presence.js`, read its header): a cloud of ~1500 small square points that can be a cursor block, a sphere, torus, cube, helix, plane, ring, a flat pixel grid or a scattered cloud and
  morph between them (`shape`, `to`, `k`). It reacts to the song (`energy`, `speak` = `f.a.vox`, `kick` = `f.kick`, `spec` = `f.spec`) and can show thin halo rings and a core glow. A few points are accent orange.
  Use it wherever the model itself appears (intro: the cursor block becomes the presence; verses: a smaller presence that "speaks" with the rap via `speak`; choruses: big and central; verse3: four small presences with different shapes for the four subagents, connected by hairlines, one at a time lit by the accent; bridge: the pixel grid waking up and resolving into the presence; outro: dim, in a corner).
  No face, no eyes, no limbs. Try `node preview.mjs --page lookdev.html --t 12.5 --scale 0.6` to see the shapes.
* **Motion** stays beat-locked and energetic (that is what makes it a music video): hard cuts on the beat, scale/position snaps with ease-out, slow camera pushes, parallax, scrolling type, masks and wipes built from hairlines and flat rectangles, counters that tick on the kick, point bursts (a few dozen square points, not confetti), shock-wave rings on kicks, scan lines. The mood changes through *contrast, scale and speed*, not through hue.
  Verses: calm, dark, precise. Pre-choruses: tension via speed, density and shake. Choruses: bigger, brighter (paper-white panels and full-screen white flashes are allowed, black type on a paper background is allowed), bolder type, still monochrome + accent. Chorus 3: the biggest.
* **Compositor** (already restyled in `core.js`): subtitles (white, centred, y=968, thin accent underline on the current word, soft bottom shade) unless `ownLyrics: true`; a small HUD (title top-left y~62, timecode top-right, hairline progress at the very bottom) unless the scene sets `hud: false`;
  grain and vignette; transitions in black/paper (+ one accent bar). Keep the top ~90 px and the bottom ~140 px free of important content. `V.glow` large radii are drawn non-additively for speed (fine).

## Porting your scene (you already built the first version: keep what is good)

Keep the **timing, the one-idea-per-lyric-line structure, the choreography on the beat and the engineering** (determinism, caches), but redraw it in the new language: replace every colourful/toy/cartoon element with a restrained, technical equivalent
(dry diagrams, wireframes, UI as hairline wireframes with `graphite` panels, monospace data), drop gags that are silly (tumbleweed, mug, pouf, hearts, sheep, cobwebs, bugs with legs, sunglasses...) and replace them with a serious visual metaphor for the same lyric line.
Pix -> `V.Presence`. Use fewer, larger, more deliberate elements and more empty space; make the frames look like a high-end title sequence / motion-graphics piece.

**Self-check with numbers**: `node qa.mjs color` prints, per section, mean saturation and the share of "colourful" pixels and lists the offending times; your section must stay clean (colourful share < 6 %, no purple/blue/green/cyan hue clusters). And look at the frames.
Performance budget as before (< ~120 ms per frame flushed; preview prints real timings now).
