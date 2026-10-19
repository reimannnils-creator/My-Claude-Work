#!/bin/bash
# Sichert den Arbeitsstand regelmäßig (WIP-Commits auf dem Feature-Branch). Läuft endlos im Hintergrund.
cd "$(dirname "$0")/.." || exit 1
while true; do
  if [ -n "$(git status --porcelain)" ]; then
    git add -A
    git commit -q -m "WIP: automatischer Zwischenstand

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_016Znnymqhoc4oAckeLyAMUU" 2>/dev/null
    for d in 0 2 4 8; do sleep $d; git push -q -u origin claude/amazing-ptolemy-1evvm6 2>/dev/null && break; done
  fi
  sleep 300
done
