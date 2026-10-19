#!/bin/bash
# Startet einen Browser-Test, sobald einer von 2 Plätzen frei ist (mehrere Agenten teilen sich 4 CPU-Kerne).
# Aufruf: htmldungeons/tools/browser.sh node htmldungeons/tools/shot.cjs --steps="..."
while true; do
  for i in 1 2; do
    exec {fd}>"/tmp/hd-chromium-$i.lock"
    if flock -n "$fd"; then "$@"; rc=$?; flock -u "$fd"; exec {fd}>&-; exit $rc; fi
    exec {fd}>&-
  done
  sleep 2
done
