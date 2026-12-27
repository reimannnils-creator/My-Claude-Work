#!/usr/bin/env bash
# Aqua 2.0 starten (macOS / Linux): legt beim ersten Mal eine Python-Umgebung an und öffnet den Web-Chat.
#   ./scripts/start.sh [MODELLVERZEICHNIS]
set -euo pipefail
cd "$(dirname "$0")/.."
MODEL="${1:-modell}"
if [ ! -f "$MODEL/config.json" ]; then
  echo "Kein Modell gefunden unter '$MODEL'. Bitte das Modellverzeichnis angeben:"
  echo "  ./scripts/start.sh PFAD/ZUM/MODELL"
  exit 1
fi
PY="${PYTHON:-python3}"
if [ ! -d .venv ]; then
  echo "Erstelle Python-Umgebung (.venv) für Aqua 2.0 ..."
  "$PY" -m venv .venv
  ./.venv/bin/pip install --upgrade pip >/dev/null
  ./.venv/bin/pip install numpy regex torch
fi
echo "Starte Aqua 2.0 ..."
exec ./.venv/bin/python -m kern serve --model "$MODEL" --open
