# ThisTown - automated Roblox-style Shorts for @animatedthistown

Everything is code: a WebGL 3D engine (no libraries), photo-based textures (generated once, reusable), music and sound effects, a story
format and a pipeline that turns a JSON story into a finished vertical video and uploads it through Zernio.

```
stories/*.json ──► tools/tts.py ──► tools/render_video.mjs ──► tools/audio.py ──► tools/make_video.py ──► out/<id>/final.mp4
 (one per Short)   (voice clips)    (headless 3D frames)       (music+sfx mix)     (mux + QC + meta)        │
                                                                                                          ▼
                                                      tools/zernio.py upload  ──► YouTube Short (scheduled)
                                                      tools/slots.py          ──► posting-time experiments + analytics
```

| Path | What |
|------|------|
| `engine/` | `core.js` renderer (shadows, sky, fog), `textures.js` + `assets/tex/*.jpg`, `characters.js` (Roblox rig, hair styles, faces, outfits, cast presets, clips), `props.js`, `world.js` (locations, time of day, weather), `director.js` (story -> animation, cameras, captions), `player.html` |
| `tools/` | `make_video.py` (full pipeline), `tts.py`, `render_video.mjs`, `audio.py`, `zernio.py`, `slots.py`, `preview_story.mjs`, `test_locations.mjs`, `char_sheet.mjs` (character line-ups), `make_textures.py` (texture pipeline) |
| `docs/` | `STORY_FORMAT.md`, `CONTENT_GUIDE.md`, `PIPELINE.md`, `AUTOMATION.md` (daily runbook) |
| `stories/` | one JSON per video |
| `data/posts.jsonl` | log of every upload with views -> drives the posting-time experiment |
| `channel.json` | channel settings (account id, voice, hashtags, slots, render size) |

Quick start: see `docs/PIPELINE.md`. Daily automation: `docs/AUTOMATION.md`.
Secrets: the Zernio API key is **never** stored in the repo; it comes from `$ZERNIO_API_KEY` or from a network secret for `zernio.com`.
