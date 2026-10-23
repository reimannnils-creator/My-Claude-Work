#!/bin/bash
# Startet die Villager-Talk-Brücke (beim ersten Mal wird die Python-Umgebung eingerichtet).
# Linux braucht PortAudio fürs Mikrofon:  sudo apt install libportaudio2
cd "$(dirname "$0")"
if [ ! -d .venv ]; then
  echo "Erster Start: Python-Umgebung wird eingerichtet (einmalig, ein paar Minuten) ..."
  (python3.12 -m venv .venv || python3.11 -m venv .venv || python3 -m venv .venv) 2>/dev/null
  .venv/bin/python -m pip install --upgrade pip
  .venv/bin/python -m pip install -r requirements.txt
fi
.venv/bin/python villager_talk_bridge.py "$@"
