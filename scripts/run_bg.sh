#!/bin/bash
# Startet einen langen Job entkoppelt im Hintergrund mit festem Thread-Budget.
# Nutzung: scripts/run_bg.sh <run-name> <threads> <befehl...>
# Log: $STIMME_DATA/runs/<run-name>/stdout.log (angehängt), PID: .../pid, Ende: .../exitcode (+ FINISHED bei Exit 0)
set -e
NAME=$1; THREADS=$2; shift 2
RUN=${STIMME_DATA:-/home/user/stimme-data}/runs/$NAME
mkdir -p "$RUN"; rm -f "$RUN/FINISHED" "$RUN/exitcode"
cd "$(dirname "$0")/.."
OMP_NUM_THREADS=$THREADS MKL_NUM_THREADS=$THREADS OPENBLAS_NUM_THREADS=$THREADS OMP_WAIT_POLICY=${OMP_WAIT_POLICY:-PASSIVE} \
  nohup setsid bash -c '"$@"; rc=$?; echo $rc > "$0/exitcode"; [ $rc -eq 0 ] && touch "$0/FINISHED"; exit $rc' "$RUN" "$@" >> "$RUN/stdout.log" 2>&1 < /dev/null &
echo $! > "$RUN/pid"
echo "gestartet: $NAME (pid $(cat $RUN/pid), $THREADS Threads) -> $RUN/stdout.log"
