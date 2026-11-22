#!/usr/bin/env bash
# no re-render: takes the finished picture of episode 77, lays a stronger vignette on it (ffmpeg) and the new sound track (build_audio.py -> audio/mix.wav)
set -euo pipefail
cd "$(dirname "$0")"
python3 build_audio.py
ffmpeg -y -v error -i ../77_longform_bedwars-3d/out/77_longform_bedwars-3d.mp4 -i audio/mix.wav -map 0:v -map 1:a -vf "vignette=angle=PI/3.4" \
  -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p -c:a aac -b:a 192k -t 119.92 -movflags +faststart out/85_longform_bedwars-3d-cowbell.mp4
ffmpeg -y -v error -i audio/mix.wav audio/mix.flac && rm -f audio/mix.wav
ffmpeg -hide_banner -nostats -i out/85_longform_bedwars-3d-cowbell.mp4 -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|LRA|Peak):"
