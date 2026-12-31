#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
python3 build_audio.py
ffmpeg -y -v error -i ../78_minecraft_bedwars-3d-short/out/78_minecraft_bedwars-3d-short.mp4 -i audio/mix.wav -map 0:v -map 1:a -vf "vignette=angle=PI/3.4" \
  -c:v libx264 -preset slow -crf 22 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart out/87_minecraft_bedwars-3d-short-cowbell.mp4
ffmpeg -y -v error -i audio/mix.wav audio/mix.flac && rm -f audio/mix.wav
ffmpeg -hide_banner -nostats -i out/87_minecraft_bedwars-3d-short-cowbell.mp4 -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|LRA|Peak):"
