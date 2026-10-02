# Design v2 — more colour, more design

The first cut of the film used exactly one accent colour (orange). On request the film now has a **colour system**
and a richer design. The terminal aesthetic stays (near-black `#0d0d0d`, phosphor grey text, system monospace, calm,
precise, lots of negative space, motion always eased) — colour and depth are added *on top of it*, with meaning.

## The rules

1. **The robot stays orange** (`--bot`, `#ff7a1a`) in every scene: he is the one constant. His subtitles are orange.
2. **Live code numbers stay orange** (`--num`) in every scene: orange = "this is the live value". Do not recolour them.
3. **Each scene has its own accent hue.** `Shot.init` writes it on the stage automatically from `timeline.json`
   (`scene.theme`, a shot may override it with `shot.theme`): `--acc`, `--acc2` and the two background glow colours
   `--bg-a`, `--bg-b`. Everything that was "orange highlight" (lit outlines, active labels, chips, progress, strokes,
   file tags, check boxes ...) must now use **`var(--acc)`** (or `--acc2`, or a named colour below), never `#ff7a1a`.
   Only the robot himself, his glow and the live number keep the literal orange (`var(--bot)`, `var(--num)`).
   | scene | theme | accent | | scene | theme | accent |
   |---|---|---|---|---|---|---|
   | 1 wake-up | orange | #ff7a1a | | 8 Claude Code | code | #46e08a (terminal green) |
   | 2 the map | map | #35d4e6 cyan | | 9 Claude Design | design | #ff5ca8 pink |
   | 3 chat app | chat | #5a9bff blue | | 10 Cowork | cowork | #2dd4bf teal |
   | 4 menu | menu | #7c8cff indigo | | 11 quiz | quiz | #ffd23f yellow (+ model colours) |
   | 5 models | models/per model | see below | | 12 making of | making | #35d4e6 cyan (+ red/green for the bug) |
   | 6 effort | effort | #ffc542 gold (+ the effort ramp) | | 13 prompt | prompt | #ff7a1a orange |
   | 7 thinking | think | #b79cff lavender | | | | |
4. **The models have fixed colours everywhere** (scene 5 and every later appearance: menus, pills, steps, the quiz):
   Haiku `--m-haiku` mint `#4be0a0` · Sonnet `--m-sonnet` blue `#5a9bff` · Opus `--m-opus` violet `#a58bff` ·
   Fable `--m-fable` gold `#ffc542` · Mythos `--m-mythos` crimson `#ff5b6e`. Scene 5 shots 032-041 have per-model themes
   (the accent cross-fades automatically when the model changes: 031 models → 032 haiku → 034 sonnet → 036 opus →
   038 fable → 041 mythos → 042 models). Use `.m-haiku` etc. on chips, or the variables directly.
5. **Effort has a cool-to-hot ramp**: Low `--e1` cyan `#35d4e6` · Medium `--e2` green `#4be0a0` · High `--e3` gold `#ffc542` ·
   Extra high `--e4` pink `#ff5ca8` · Max `--e5` violet `#b06bff`. Scene 6 colours the dial arc, detents, labels, gauges
   and the glow by the current level (interpolate between the ramp colours with `color-mix`); the later scenes (7, 11)
   reuse the same colours for effort slots.
6. **Named colours** (use them for categories, chips, stamps, code syntax, diagrams): `--c-cyan --c-blue --c-indigo
   --c-violet --c-pink --c-gold --c-mint --c-teal --c-red --c-lime`. `--err` / `--ok` are red / green for errors and checks.
   Quiz verdict stamps: CORRECT green (`--ok`), GOOD blue, FINE gold, BOLD pink.
7. **Derive tints with `color-mix`**, never with hard-coded rgba of orange:
   `color-mix(in srgb, var(--acc) 35%, transparent)` for a glow, `color-mix(in srgb, var(--acc) 12%, #101010)` for a
   tinted panel. `--acc-dim` is the accent at 45 % on the background. Gradients are welcome:
   `linear-gradient(90deg, var(--acc), var(--acc2))` for bars, strokes, labels, lit edges.
8. **Backgrounds.** Every scene already gets two soft colour glows and a faint tinted dot grid behind everything
   (`.bgfx`, added by `Shot.init`, drifting slowly with the global film frame, fading in over the first 36 frames of a
   scene and out over the last 36, so every scene still starts and ends on the plain `#0d0d0d` stage). Do not paint
   opaque full-stage backgrounds over it; use translucent panels (`.glass` in lib/ui.css, or
   `background: color-mix(in srgb, var(--acc) 8%, rgba(16,16,16,.82))`). A shot that needs the plain stage may call
   `Shot.init({ bg: false })`.
9. **Design upgrades that are encouraged** (keep them calm and precise):
   - depth: soft shadows under windows/cards, a 1 px light top edge (`inset 0 1px 0 rgba(255,255,255,.07)`), glass panels,
     layered parallax, accent glows on lit things (`box-shadow: 0 0 28px color-mix(...)`).
   - colour as meaning: devices/windows get their own hue where they are named (phone, tablet, laptop, browser,
     terminal, editor), chips/tags by category, code in colour (keywords, strings, numbers), diagrams with 2-3 hues,
     progress/gauges as gradients, state colours (off dim, on accent).
   - typography hierarchy in the system mono font: size, weight (bold/regular), letter-spacing, dim vs bright, an accent
     word inside a headline, small caps labels (`text-transform: uppercase; letter-spacing: .12em`).
   - richer compositions: accent rules/lines, corner brackets, tick marks, subtle grids in the accent hue, gradient
     strokes. No images, no emoji, no logos.
10. **Unchanged contracts:** shot lengths, timing of narration and sound cues, live code lines and curves, handoff
    states (scene borders = plain stage; the background fades take care of that), the 20 px minimum text size, the
    subtitle band (y > 950) free of content, no logos, no prices/benchmarks, English only, determinism (no random).
    Contrast: text must stay readable on the tinted glows (the glows are dark and soft; keep text `--fg` or a bright tint).

## Checking your work

- `node tools/stills.js NNN` (contact sheet) and `--at=...` full-size stills as before; compare with the old look: more
  colour, but still dark and calm. Squint test: every scene should read as "its colour" at a glance, with the orange
  robot popping out of it.
- `node tools/lint.js N-M --n=8` (page errors, band, small text) and `node tools/determinism.js N f`.
- Grep your files for leftovers: `grep -n "ff7a1a\|255, 122, 26\|255,122,26" shots/NNN.html` — each hit must be the robot
  or a live number, otherwise convert it.
