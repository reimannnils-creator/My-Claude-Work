#!/usr/bin/env bash
# Append the subscribe outro to a finished short (owner wish 26.11.: every video of the day asks for a subscription).
#   bash youtube/append_outro.sh <episode> minecraft|math
# Keeps the original as out/<episode>.no-outro.mp4 and writes the new out/<episode>.mp4 (same name, so zernio_upload.py picks it up).
set -euo pipefail
cd "$(dirname "$0")/.."
EP="$1"; KIND="$2"
OUT="episodes/$EP/out/$EP.mp4"; ORIG="episodes/$EP/out/$EP.no-outro.mp4"
OUTRO=$([[ "$KIND" == minecraft ]] && echo episodes/101_outro_minecraft-subscribe/out/101_outro_minecraft-subscribe.mp4 || echo episodes/102_outro_math-subscribe/out/102_outro_math-subscribe.mp4)
[[ -f "$ORIG" ]] || cp "$OUT" "$ORIG"
ffmpeg -y -v error -i "$ORIG" -i "$OUTRO" -filter_complex \
  "[0:v]fps=30,scale=1080:1920,setsar=1[v0];[1:v]fps=30,scale=1080:1920,setsar=1[v1];[0:a]aresample=48000,aformat=channel_layouts=stereo[a0];[1:a]aresample=48000,aformat=channel_layouts=stereo[a1];[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]" \
  -map "[v]" -map "[a]" -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart "$OUT"
echo "$OUT: $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT") s (outro $KIND appended)"
