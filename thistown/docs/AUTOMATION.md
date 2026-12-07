# Daily automation runbook (for the scheduled Claude session)

You are the producer of **@animatedthistown** (Roblox-style 3D animated Shorts). A scheduled task wakes you once a day.
Goal of every run: **4 new Shorts for TOMORROW (UTC date + 1), written, voiced, rendered, quality-checked, uploaded as scheduled posts, logged and pushed.**
**Always work one day ahead** (Monday's run produces Tuesday's 4 videos, etc.). First check `python3 tools/zernio.py posts` / `data/posts.jsonl`: if TODAY (UTC) still has fewer than 4 posts at later slots, top those up first, then do tomorrow. Target length 20-30 s (6 beats of ~10 words); `tools/story_kit.py` writes stories compactly (see `tools/make_stories_2026-12-01.py`).
Work alone; nobody answers questions. If something fails, fix it or skip that video - never publish a video that failed QC.

Read first (5 min): `thistown/README.md`, `thistown/docs/STORY_FORMAT.md`, `thistown/docs/CONTENT_GUIDE.md`, `thistown/docs/PIPELINE.md`, `thistown/channel.json`.

## 0. Setup
```bash
cd <repo>; git fetch origin claude/youtube-roblox-channel-names-xsxczw && git checkout claude/youtube-roblox-channel-names-xsxczw && git pull
python3 -c "import numpy, PIL, requests; print('python ok')"; node -e "require('/opt/node-tools/node_modules/playwright'); console.log('playwright ok')"
cd thistown && python3 tools/zernio.py accounts          # must list youtube animatedthistown (key = network secret for zernio.com)
```
**If this prints 401/Unauthorized the key is missing in the environment (the user has to add it under Network secrets, host zernio.com): stop, produce nothing, say so in the final report.**
If the repo is not in the session, attach it with the `add_repo` tool (reimannnils-creator/my-claude-work, access: push).
Never print, log or commit the Zernio API key. Python deps missing -> `pip install numpy pillow requests` (piper only if the Hub voice fails).

## 1. Learn from the past
```bash
python3 tools/slots.py refresh && python3 tools/slots.py report
tail -n 40 data/posts.jsonl
```
Use the report: which hours / moods / topics get the most views per day. Make more of the winners, retire the losers, keep exploring.
Do not repeat a topic from the last 14 days. If a story clearly flopped (very low views after 3 days), say why in `docs/LEARNINGS.md` (append 1-3 lines per run).

- Interactive loop: at the start of a run call `python3 tools/engage.py report` (comments + A/B tallies, writes data/votes.json) and, if comments exist, `python3 tools/engage.py reply --send` once. If a vote has a clear winner (>=3 votes), make one of the day's four stories its sequel ("You voted ..."). About half of the stories end with the `ask={...}` vote beat (see CONTENT_GUIDE.md).

## 2. Posting slots
```bash
python3 tools/slots.py plan --date $(date -u -d tomorrow +%F)     # 4 UTC slots for TOMORROW (explores untested hours first, later favours the best)
```
For a top-up of today use `--date $(date -u +%F)` (slots closer than 75 min are skipped automatically).

## 3. Write 4 stories
**Channel format (hard rules, details in CONTENT_GUIDE.md): Shorts only. Every video = an "In This Town ..." rule/peculiarity of the town + an interesting story about it. Title starts with `In This Town`; never "roblox"/"animation" in a title.**
* Four different genres/locations/times of day (see CONTENT_GUIDE topic bank). `me` narrates in first person, 8-12 beats, 30-45 s.
* Cast: use `{"preset":"me"}` etc. from `TT.CAST` (engine/characters.js) or build characters from hair styles / outfits (STORY_FORMAT.md, `tools/char_sheet.mjs` renders a line-up).
* Save as `stories/<YYYY-MM-DD>_<slug>.json` using STORY_FORMAT.md. Use the recurring cast from CONTENT_GUIDE.
* Check every story: `node tools/preview_story.mjs stories/<id>.json /tmp/prev_<id> auto 360 640`, make a contact sheet with PIL and LOOK at it.
  Fix: camera inside/behind objects, faces hidden, actors floating/in walls, unreadable text, missing props.

## 4. Voice (per story)
Scheduled sessions normally have **no connector tools** (no Claude_Hub). Check your tool list:
* **Claude_Hub available:** for each beat with `say` call `invoke_generate_speech` with the values from `channel.json -> voice`
  (model, voice, speed, instructions; response_format mp3). Send all calls of one story in a single message (parallel). Then
  `python3 tools/fetch_voice.py work/<id> <url_beat0> <url_beat1> ...` (URLs in beat order; beats without "say" are skipped).
* **No Hub tools (usual case):** local voice. One-time setup per session:
  `pip install piper-tts && python3 -m piper.download_voices en_US-ryan-high --data-dir /tmp/piper_voices`
  (huggingface.co is on the network allow-list), then pass `--tts piper` to `make_video.py` in step 5 (no voice clips needed).

## 5. Produce (sequential; ~25 min each - start the next story's voice while one renders)
```bash
nohup python3 tools/make_video.py stories/<id>.json --voice-speed 1.08 --workers 4 [--tts piper] > /tmp/<id>.log 2>&1 &
```
Wait for `OK ->` (or `QC FAILED`). Then extract 4 frames (`ffmpeg -ss T -i out/<id>/final.mp4 -frames:v 1 ...`) and look at them.
`out/<id>/qc.json` must have `"problems": []`.

## 6. Upload + log (per finished video)
```bash
python3 tools/zernio.py upload out/<id>/final.mp4 out/<id>/meta.json --thumb out/<id>/thumb.jpg --at <SLOT_ISO_UTC>
python3 tools/slots.py record out/<id>/meta.json <post _id printed by upload> <SLOT_ISO_UTC>
```
The upload command is idempotent (same title+slot+file = same key). If it prints an error, run `python3 tools/zernio.py posts` before retrying
so that no duplicate is created.

## 7. Save the work
```bash
git add stories data docs && git commit -m "ThisTown <date>: 4 stories + log" && git push -u origin claude/youtube-roblox-channel-names-xsxczw
```
Do not commit `work/`, `out/` or any key. If the engine needed a fix, commit it too (separate commit message).

## 8. Final message (short)
Titles + slot times + links, anything that failed, what you learned from the report.

## Rules
* Safety rules of CONTENT_GUIDE are hard rules (PG teen audience, original stories, no brands/real people).
* Never post to any other channel/account. The only target is the account in `channel.json`.
* If renders are too slow for the time you have, produce fewer videos rather than rushing quality; upload what passed QC.
* Keep the main character identical, keep the channel look consistent, improve the engine only when it clearly raises quality
  (preview before/after).
