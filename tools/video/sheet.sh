#!/bin/sh
# Contact sheet of preview PNGs: ./sheet.sh <dir> <out.png> [cols=4] [thumb_width=480]
# Frames are tiled in file-name order (time order), each thumbnail keeps 16:9.
dir=$1; out=$2; cols=${3:-4}; w=${4:-480}
n=$(ls "$dir"/t_*.png | wc -l); rows=$(( (n + cols - 1) / cols ))
ffmpeg -y -loglevel error -pattern_type glob -i "$dir/t_*.png" -vf "scale=$w:-1,tile=${cols}x${rows}:padding=4:color=black" -frames:v 1 "$out" && echo "wrote $out ($n frames)"
