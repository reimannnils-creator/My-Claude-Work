#!/bin/bash
# Cron-Lauf auf dem eigenen Server: messen (nur im Zeitfenster) und auf limits-data pushen.
# crontab: */5 * * * * $HOME/claude-limits/scripts/claude_limits/server_run.sh
DIR="$(cd "$(dirname "$0")" && pwd)"
CLI="$(ls -1d "$HOME"/.claude/remote/ccd-cli/* 2>/dev/null | sort -V | tail -n 1)"
mkdir -p "$HOME/claude-limits/bin" && [ -n "$CLI" ] && ln -sfn "$CLI" "$HOME/claude-limits/bin/claude"
export PATH="$HOME/claude-limits/bin:/usr/local/bin:/usr/bin:/bin"
export GIT_SSH_COMMAND="ssh -i $HOME/.ssh/claude_limits_ed25519 -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new"
LOG="$HOME/claude-limits/limits.log"
exec 9>"$HOME/claude-limits/.lock"
flock -n 9 || exit 0
out="$(cd "$DIR" && timeout 270 python3 publish.py 2>&1 | tail -n 1)"
echo "$(TZ=Europe/Berlin date '+%F %T') $out" >> "$LOG"
tail -n 2000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
