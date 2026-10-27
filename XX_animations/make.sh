#!/usr/bin/env bash
# Build one episode end to end and leave a complete, self-contained work folder behind.
#
#   ./make.sh <episode-folder-name>                      full build (audio, video, stills, checks, checksums)
#   ./make.sh <episode-folder-name> --stills 2,5,9 --out /tmp/stills    only render preview frames (fast)
#
# Result inside episodes/<ep>/ :
#   out/<ep>.mp4                final video
#   audio/mix.flac              final mix (lossless)      audio/voice/*.mp3  the spoken lines
#   work/stems/*.mp3            voice / sfx / music exactly as mixed
#   work/logs/*.log             build_audio + render output (incl. the masking check)
#   work/checks/*.txt           loudness / duration / stream info of the final mp4
#   work/stills/*.png + contact_sheet.png
#   work/MANIFEST.sha256        checksums of every file in the folder
set -euo pipefail
cd "$(dirname "$0")"

EP="episodes/${1:?usage: ./make.sh <episode-folder-name> [render.js options]}"
[[ -d "$EP" ]] || { echo "no such episode: $EP" >&2; exit 1; }
NAME="$(basename "$EP")"
mkdir -p "$EP/work/logs" "$EP/work/checks" "$EP/work/stills" "$EP/work/stems"

if [[ -f "$EP/textures.list" ]]; then
  bash pipeline/download_textures.sh | tee "$EP/work/logs/textures.log"
  python3 pipeline/pack_textures.py "$EP" | tee -a "$EP/work/logs/textures.log"
fi
python3 "$EP/build_audio.py" 2>&1 | tee "$EP/work/logs/build_audio.log"

if [[ $# -gt 1 ]]; then                       # preview mode: just the requested stills
  node pipeline/render.js "$EP" "${@:2}"
  exit 0
fi

node pipeline/render.js "$EP" 2>&1 | tee "$EP/work/logs/render.log"

# evenly spaced preview frames + contact sheet
TOTAL=$(python3 -c "import json; print(json.load(open('$EP/timeline.json'))['total'])")
TIMES=$(python3 -c "t=$TOTAL; print(','.join(f'{t*(i+.5)/12:.2f}' for i in range(12)))")
rm -f "$EP"/work/stills/t*.png
node pipeline/render.js "$EP" --stills "$TIMES" --out "$EP/work/stills" > "$EP/work/logs/stills.log" 2>&1
python3 pipeline/contact_sheet.py "$EP/work/stills" "$EP/work/stills/contact_sheet.png" 6 300

# lossless copy of the final mix, then drop the big intermediate wav
ffmpeg -y -v error -i "$EP/audio/mix.wav" "$EP/audio/mix.flac" && rm -f "$EP/audio/mix.wav"

# checks on the delivered file
{
  echo "== $NAME.mp4"; ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,r_frame_rate -of default=nw=1 "$EP/out/$NAME.mp4"
  echo "== loudness (target -14 LUFS, true peak <= -1.5 dBFS)"
  ffmpeg -hide_banner -nostats -i "$EP/out/$NAME.mp4" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|LRA|Peak):" || true
} > "$EP/work/checks/final_video.txt"
cat "$EP/work/checks/final_video.txt"

( cd "$EP" && find . -type f ! -path "./work/MANIFEST.sha256" -print0 | sort -z | xargs -0 sha256sum > work/MANIFEST.sha256 )
echo "done: $EP  ($(wc -l < "$EP/work/MANIFEST.sha256") files, checksums in work/MANIFEST.sha256)"
