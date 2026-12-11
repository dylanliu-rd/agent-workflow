#!/usr/bin/env bash
# Calls the agent API with the session cookie of this run.
# Usage: scripts/api.sh RUN_DIR METHOD PATH [json-body]
# Prints "<status>" on the first line and the response body after it; appends the same to $RUN_DIR/http.log.
set -euo pipefail
RUN_DIR=${1:?RUN_DIR required}
METHOD=${2:?METHOD required}
URL_PATH=${3:?PATH required}
BODY=${4:-}
PORT=$(cat "$RUN_DIR/port")
JAR="$RUN_DIR/cookies.txt"
[ -f "$JAR" ] || { echo "no cookie jar; run login.sh first" >&2; exit 1; }

OUT=$(mktemp)
if [ -n "$BODY" ]; then
  STATUS=$(curl -s -o "$OUT" -w '%{http_code}' -b "$JAR" -X "$METHOD" -H 'content-type: application/json' --data "$BODY" "http://localhost:$PORT$URL_PATH")
else
  STATUS=$(curl -s -o "$OUT" -w '%{http_code}' -b "$JAR" -X "$METHOD" "http://localhost:$PORT$URL_PATH")
fi
{
  echo "$(date +%H:%M:%S) $METHOD $URL_PATH ${BODY:+body=$BODY}"
  echo "$STATUS"
  cat "$OUT"; echo
} >>"$RUN_DIR/http.log"
echo "$STATUS"
cat "$OUT"; echo
rm -f "$OUT"
