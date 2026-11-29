# Learnings (append short notes after every daily run)

* 2026-11-29: engine v1 built. Hub TTS (gpt_4o_mini_tts / ash) reads slowly (~2.4 words/s) -> use `--voice-speed 1.2`.
* Rendering 1080x1920 in software WebGL costs ~1 frame/s on 4 cores.
* 2026-11-29 (look upgrade): procedural textures were far too flat -> generated 27 photo textures with Claude Hub `invoke_generate_image` (flux_2_pro, 6 credits each),
  made seamless + colour-neutral by `tools/make_textures.py` (raw images in `assets/raw`, results in `engine/assets/tex`). Materials multiply a tint with the neutral texture, so
  one texture serves every colour (facade_* variants are pre-recoloured). Re-run `python3 tools/make_textures.py` after replacing a raw image; new textures = add name to CONFIG + `TT.ASSET_LIST`.
* Characters: hair is built from rounded-box caps + ellipsoid clumps with the strand texture (`hair.jpg`), parts in front of the forehead / on top live in the `hairTop` group that hides under hats.
  Hair clumps must not cast shadows (their shadows dirty faces). Faces are canvas-painted at 512px (iris, highlights, brows in hair colour, blush) - see `tools/char_sheet.mjs face`.
  Shirts are canvas-painted per outfit (collar, pockets, drawstrings, zipper, graphics) over the fabric photo; sleeves/cuffs/belt/shoes are geometry.
* Non-uniform node scale needs the normal matrix (`M.normalMat`) - fixed in core.js; `R.dome` / `R.cone` / `R.sphere` + `node.scale=[x,y,z]` give ellipsoids.
* Scheduled (cron) sessions have NO connector tools (no Claude_Hub) and the Zernio key must be a Network secret of the environment (set by the user in the environment settings, not by Claude).
