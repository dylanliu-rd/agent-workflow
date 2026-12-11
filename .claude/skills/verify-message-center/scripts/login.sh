#!/usr/bin/env bash
# Logs in through the development-only dev-login route and stores the session cookie in $RUN_DIR/cookies.txt.
# Usage: scripts/login.sh RUN_DIR [email] [business-host]
# Defaults: DEV_LOGIN_EMAIL / DEV_LOGIN_HOST from backend/.env.
set -euo pipefail
RUN_DIR=${1:?RUN_DIR required}
ROOT=$(cat "$RUN_DIR/root")
PORT=$(cat "$RUN_DIR/port")
env_get() { grep -E "^$1=" "$ROOT/backend/.env" | head -1 | cut -d= -f2-; }
EMAIL=${2:-$(env_get DEV_LOGIN_EMAIL)}
HOST=${3:-$(env_get DEV_LOGIN_HOST)}
[ -n "$EMAIL" ] && [ -n "$HOST" ] || { echo "email and host required (args or DEV_LOGIN_EMAIL / DEV_LOGIN_HOST)" >&2; exit 1; }

JAR="$RUN_DIR/cookies.txt"
rm -f "$JAR"
PSQL="$(dirname "$0")/psql.sh"
BIZ_ID=$("$PSQL" "select id from business where host='$HOST';" || true)
AGENTS_BEFORE=$([ -n "$BIZ_ID" ] && "$PSQL" "select count(*) from business_user where business_id='$BIZ_ID';" || echo 0)
STATUS=$(curl -s -o /dev/null -w '%{http_code}' -c "$JAR" --get \
  --data-urlencode "email=$EMAIL" --data-urlencode "host=$HOST" \
  "http://localhost:$PORT/oauth/dev/login")
grep -q $'\tsession\t' "$JAR" 2>/dev/null || { echo "dev login answered $STATUS but set no 'session' cookie (APP_ENV must be development)" >&2; exit 1; }

CHECK=$(curl -s -o /dev/null -w '%{http_code}' -b "$JAR" "http://localhost:$PORT/features")
[ "$CHECK" = "200" ] || { echo "session cookie stored but GET /features answered $CHECK" >&2; exit 1; }
# dev-login ensures the user and its agent (business_user) in the business; record what it created so it can be removed.
# the Nest logger colors its output; strip ANSI escapes before parsing
LOGLINE=$(sed -E 's/\x1b\[[0-9;]*m//g' "$RUN_DIR/backend.log" | grep -o 'dev-login outcome=success user_id=[^ ]* business_id=[^ ]*' | tail -1)
USER_ID=$(echo "$LOGLINE" | sed -E 's/.*user_id=([^ ]*).*/\1/')
BIZ_ID=$(echo "$LOGLINE" | sed -E 's/.*business_id=([^ ]*).*/\1/')
AGENTS_AFTER=$("$PSQL" "select count(*) from business_user where business_id='$BIZ_ID';")
printf '{"email":"%s","host":"%s","userId":"%s","businessId":"%s"}\n' "$EMAIL" "$HOST" "$USER_ID" "$BIZ_ID" >"$RUN_DIR/login.json"
if [ "$AGENTS_AFTER" != "$AGENTS_BEFORE" ]; then
  echo "$USER_ID $BIZ_ID" >>"$RUN_DIR/created-agents.txt"
  echo "note: dev login created a business_user row (user $USER_ID in business $BIZ_ID); remove it before teardown with:"
  echo "  $PSQL \"delete from business_user where user_id='$USER_ID' and business_id='$BIZ_ID';\""
fi
echo "logged in as $EMAIL at $HOST (dev login $STATUS, GET /features $CHECK); user $USER_ID, business $BIZ_ID; cookies: $JAR"
