#!/usr/bin/env bash
# Render several stories one after another (renders already use all CPU cores, so no parallelism between videos).
# usage: tools/batch.sh stories/a.json stories/b.json ...   (voice clips must already be in work/<id>/voice_raw)
cd "$(dirname "$0")/.."
for s in "$@"; do
  echo "=== $s"
  python3 tools/make_video.py "$s" --voice-speed 1.35 --workers 4 || echo "FAILED: $s"
done
echo "=== batch finished"
