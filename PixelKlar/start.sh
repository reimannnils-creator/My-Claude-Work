#!/usr/bin/env bash
# Startet PixelKlar unter Linux/macOS. Beim ersten Start wird eine virtuelle
# Python-Umgebung angelegt und alle Abhängigkeiten werden installiert.
set -e
cd "$(dirname "$0")"
PY=${PYTHON:-python3}
if [ ! -d .venv ]; then
    echo "Erster Start: richte Python-Umgebung ein (einige Minuten) ..."
    "$PY" -m venv .venv
    .venv/bin/python -m pip install --upgrade pip
    .venv/bin/python -m pip install -r requirements.txt
fi
exec .venv/bin/python -m pixelklar "$@"
