#!/usr/bin/env bash
# Checks the preconditions of verify-message-center. Exit 1 at the first missing item.
set -uo pipefail
# Target checkout: VERIFY_MC_ROOT (absolute path of the message-center checkout or worktree to verify);
# defaults to the message-center clone next to this workspace.
WS=$(cd "$(dirname "$0")/../../../.." && pwd)
ROOT=${VERIFY_MC_ROOT:-$WS/../message-center}
ROOT=$(cd "$ROOT" 2>/dev/null && pwd) || { echo "VERIFY_MC_ROOT=$ROOT is not a directory" >&2; exit 1; }
[ -d "$ROOT/backend" ] || { echo "$ROOT has no backend/ — set VERIFY_MC_ROOT to a message-center checkout" >&2; exit 1; }
BACKEND="$ROOT/backend"
PG_CONTAINER="${VERIFY_MC_PG_CONTAINER:-mc-postgres}"
REDIS_CONTAINER="${VERIFY_MC_REDIS_CONTAINER:-mc-redis}"
fail() { echo "FAIL: $*" >&2; exit 1; }
ok() { echo "ok: $*"; }

[ -f "$BACKEND/.env" ] || fail "$BACKEND/.env missing — git worktrees do not carry it; copy it from the original checkout"
ok "backend/.env present"

env_get() { grep -E "^$1=" "$BACKEND/.env" | head -1 | cut -d= -f2-; }
[ "$(env_get APP_ENV)" = "development" ] || fail "APP_ENV in backend/.env is not 'development'; /oauth/dev/login is disabled"
ok "APP_ENV=development"
[ -n "$(env_get DEV_LOGIN_EMAIL)" ] && [ -n "$(env_get DEV_LOGIN_HOST)" ] && ok "DEV_LOGIN_EMAIL / DEV_LOGIN_HOST set" || echo "warn: DEV_LOGIN_EMAIL / DEV_LOGIN_HOST unset — pass email and host to login.sh"

NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
[ "$NODE_MAJOR" -ge 22 ] || fail "node $(node -v 2>/dev/null || echo missing) — backend needs Node 22 (export PATH=\"\$HOME/.nvm/versions/node/v22.23.5/bin:\$PATH\")"
ok "node $(node -v)"
command -v yarn >/dev/null || fail "yarn not found (corepack enable)"

docker ps --format '{{.Names}}' | grep -qx "$PG_CONTAINER" || fail "docker container $PG_CONTAINER not running"
"$(dirname "$0")/psql.sh" "select 1;" >/dev/null 2>&1 || fail "cannot query PostgreSQL through $PG_CONTAINER with backend/.env credentials"
ok "postgres reachable via $PG_CONTAINER"
docker ps --format '{{.Names}}' | grep -qx "$REDIS_CONTAINER" || fail "docker container $REDIS_CONTAINER not running"
[ "$(docker exec "$REDIS_CONTAINER" redis-cli ping 2>/dev/null)" = "PONG" ] || fail "redis in $REDIS_CONTAINER does not answer PING"
ok "redis reachable via $REDIS_CONTAINER"

[ -d "$ROOT/frontend/node_modules/socket.io-client" ] || fail "frontend/node_modules/socket.io-client missing — run yarn install in frontend/ (socket_listen.mjs reuses it)"
ok "socket.io-client available"
[ -d "$BACKEND/node_modules" ] || fail "backend/node_modules missing — run yarn install in backend/"
ok "backend/node_modules present"
echo "doctor: all preconditions met"
