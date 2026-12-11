#!/usr/bin/env bash
# Builds backend/ and starts its own instance on the first free port in 3001-3099.
# Usage: VERIFY_MC_ROOT=/abs/path/to/message-center[-worktree] RUN_DIR=$(scripts/launch.sh [--no-build])
# Prints the absolute RUN_DIR ($VERIFY_MC_ROOT/.tmp/verify-mc/<RUN_ID>, gitignored there) on stdout; everything else goes to stderr / files.
set -euo pipefail
# Target checkout: VERIFY_MC_ROOT (absolute path of the message-center checkout or worktree to verify);
# defaults to the message-center clone next to this workspace.
WS=$(cd "$(dirname "$0")/../../../.." && pwd)
ROOT=${VERIFY_MC_ROOT:-$WS/../message-center}
ROOT=$(cd "$ROOT" 2>/dev/null && pwd) || { echo "VERIFY_MC_ROOT=$ROOT is not a directory" >&2; exit 1; }
[ -d "$ROOT/backend" ] || { echo "$ROOT has no backend/ — set VERIFY_MC_ROOT to a message-center checkout" >&2; exit 1; }
BACKEND="$ROOT/backend"
RUN_ID=$(date +%Y%m%d-%H%M%S)-$$
RUN_DIR="$ROOT/.tmp/verify-mc/$RUN_ID"
mkdir -p "$RUN_DIR"

[ -f "$BACKEND/.env" ] || { echo "backend/.env missing (copy it from the original checkout)" >&2; exit 1; }

if [ "${1:-}" != "--no-build" ]; then
  echo "building backend (log: $RUN_DIR/build.log)" >&2
  (cd "$BACKEND" && yarn build) >"$RUN_DIR/build.log" 2>&1 || { echo "build failed, see $RUN_DIR/build.log" >&2; exit 1; }
fi
[ -f "$BACKEND/dist/src/main.js" ] || { echo "backend/dist/src/main.js missing; run without --no-build" >&2; exit 1; }

PORT=""
for p in $(seq 3001 3099); do
  if ! lsof -nP -iTCP:"$p" -sTCP:LISTEN >/dev/null 2>&1; then PORT=$p; break; fi
done
[ -n "$PORT" ] || { echo "no free port in 3001-3099" >&2; exit 1; }

cd "$BACKEND"
APP_PORT=$PORT nohup node --enable-source-maps dist/src/main >"$RUN_DIR/backend.log" 2>&1 &
PID=$!
echo "$PID" >"$RUN_DIR/pid"
echo "$PORT" >"$RUN_DIR/port"
echo "$ROOT" >"$RUN_DIR/root"

for _ in $(seq 1 60); do
  if curl -s -o /dev/null "http://localhost:$PORT/"; then
    echo "backend up: pid $PID port $PORT (log: $RUN_DIR/backend.log)" >&2
    echo "$RUN_DIR"
    exit 0
  fi
  if ! kill -0 "$PID" 2>/dev/null; then
    echo "backend exited before answering; tail of $RUN_DIR/backend.log:" >&2
    tail -20 "$RUN_DIR/backend.log" >&2
    exit 1
  fi
  sleep 1
done
echo "backend did not answer on :$PORT within 60 s; see $RUN_DIR/backend.log" >&2
kill "$PID" 2>/dev/null || true
exit 1
