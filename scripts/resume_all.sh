#!/bin/bash
# Idempotenter Supervisor: startet fehlende Trainingsläufe (mit --resume, falls Checkpoint vorhanden)
# und die Auto-Commit-Schleife. Gedacht für manuellen Aufruf nach Neustarts und als Watchdog.
# Die aktuelle Jobliste steht in scripts/jobs_active.sh (vom Orchestrator gepflegt).
cd "$(dirname "$0")/.." || exit 1
PY=/home/user/.venv-stimme/bin/python
R=${STIMME_DATA:-/home/user/stimme-data}/runs
running() { pgrep -f -- "--run $1( |\$)" >/dev/null 2>&1; }
ensure() { # name threads befehl...
  local name=$1 threads=$2; shift 2
  running "$name" && return 0
  [ -f "$R/$name/FINISHED" ] && return 0
  local extra=""; [ -f "$R/$name/ckpt_last.pt" ] && extra="--resume"
  scripts/run_bg.sh "$name" "$threads" "$@" $extra
}
pgrep -f "scripts/autocommit.sh" >/dev/null 2>&1 || { nohup setsid scripts/autocommit.sh >/dev/null 2>&1 < /dev/null & }
[ -f scripts/jobs_active.sh ] && source scripts/jobs_active.sh
exit 0
