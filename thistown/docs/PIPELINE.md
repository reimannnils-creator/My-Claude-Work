# Pipeline

## One video
```bash
# 0. write stories/<id>.json (docs/STORY_FORMAT.md) and check stills:
node tools/preview_story.mjs stories/<id>.json /tmp/prev auto 360 640        # then LOOK at the PNGs

# 1. narration: one clip per beat with "say"
#    best quality: Claude_Hub tool `invoke_generate_speech` (model gpt_4o_mini_tts, voice ash, speed 1.08,
#    instructions from channel.json -> voice.instructions), all beats of a story in ONE message (parallel), then:
python3 tools/fetch_voice.py work/<id> <url_beat0> <url_beat1> ...
#    offline fallback instead of Hub:  python3 tools/make_video.py ... --tts piper

# 2. everything else (voice processing, 1080x1920 render, music+sfx mix, mux, thumbnail, quality check):
python3 tools/make_video.py stories/<id>.json --voice-speed 1.35 --workers 4
#    -> out/<id>/final.mp4  thumb.jpg  meta.json  qc.json

# 3. publish (scheduled) and log:
python3 tools/zernio.py upload out/<id>/final.mp4 out/<id>/meta.json --thumb out/<id>/thumb.jpg --at 2026-12-01T15:00:00Z
python3 tools/slots.py record out/<id>/meta.json <post_id> 2026-12-01T15:00:00Z
```
`--now` instead of `--at` publishes immediately.

## Notes
* Render speed (software WebGL, 4 cores): ~1 frame/s at 1080x1920 -> a 43 s video needs ~25 min. Use `--size 720x1280` for drafts.
* `work/` (frames, voice) and `out/` (videos) are git-ignored; only stories, docs, data and code are committed.
* Voice clips are tightened with ffmpeg (`--voice-speed 1.35` speeds the Hub voice up 20 %, which fits Shorts pacing).
* Loudness: final mix is normalised to -14 LUFS.
* QC fails the run when: not vertical, duration outside 8-58 s, no audio, audio too quiet, black or identical frames.
* Tools needing the network: Hub voice download (media.base44.com), Zernio (zernio.com + its storage host).
