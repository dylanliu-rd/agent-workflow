#!/usr/bin/env bash
# Stops only the backend instance started by launch.sh for this RUN_DIR and proves the port is closed.
# Usage: scripts/teardown.sh RUN_DIR
set -uo pipefail
RUN_DIR=${1:?RUN_DIR required}
PID=$(cat "$RUN_DIR/pid" 2>/dev/null || true)
PORT=$(cat "$RUN_DIR/port" 2>/dev/null || true)
if [ -n "$PID" ] && kill -0 "$PID" 2>/dev/null; then
  kill "$PID"
  for _ in $(seq 1 20); do kill -0 "$PID" 2>/dev/null || break; sleep 0.5; done
  kill -0 "$PID" 2>/dev/null && { echo "pid $PID still alive after SIGTERM; sending SIGKILL" >&2; kill -9 "$PID"; }
fi
if [ -n "$PORT" ] && lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "port $PORT still listening:" >&2
  lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >&2
  exit 1
fi
echo "stopped pid ${PID:-?}; port ${PORT:-?} closed (lsof -nP -iTCP:${PORT:-?} -sTCP:LISTEN prints nothing); evidence kept in $RUN_DIR"
