#!/usr/bin/env bash
# Build one episode end to end.
#
#   ./make.sh <episode-folder-name> [render.js options]
#   ./make.sh 02_minecraft_dig-straight-down
#   ./make.sh 01_math_zero-point-zero-one --stills 2,5,9 --out /tmp/stills
set -euo pipefail
cd "$(dirname "$0")"

EP="episodes/${1:?usage: ./make.sh <episode-folder-name> [render.js options]}"
[[ -d "$EP" ]] || { echo "no such episode: $EP" >&2; exit 1; }

if [[ -f "$EP/textures.list" ]]; then
  bash pipeline/download_textures.sh
  python3 pipeline/pack_textures.py "$EP"
fi
python3 "$EP/build_audio.py"
node pipeline/render.js "$EP" "${@:2}"
