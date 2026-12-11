#!/usr/bin/env bash
# Runs one SQL statement against the dev database with the credentials from backend/.env.
# Usage: scripts/psql.sh "<sql>"      (output: psql -At, i.e. one row per line, columns separated by |)
# Credentials come from $VERIFY_MC_ROOT/backend/.env (default ../message-center). Goes through `docker exec` into the
# postgres container (default mc-postgres; override VERIFY_MC_PG_CONTAINER).
# For read-back and fixtures only; never run migration:revert or destructive SQL here.
set -euo pipefail
SQL=${1:?sql required}
# Target checkout: VERIFY_MC_ROOT (absolute path of the message-center checkout or worktree to verify);
# defaults to the message-center clone next to this workspace.
WS=$(cd "$(dirname "$0")/../../../.." && pwd)
ROOT=${VERIFY_MC_ROOT:-$WS/../message-center}
ROOT=$(cd "$ROOT" 2>/dev/null && pwd) || { echo "VERIFY_MC_ROOT=$ROOT is not a directory" >&2; exit 1; }
[ -d "$ROOT/backend" ] || { echo "$ROOT has no backend/ — set VERIFY_MC_ROOT to a message-center checkout" >&2; exit 1; }
ENV_FILE="$ROOT/backend/.env"
env_get() { grep -E "^$1=" "$ENV_FILE" | head -1 | cut -d= -f2-; }
PG_CONTAINER="${VERIFY_MC_PG_CONTAINER:-mc-postgres}"
USER_NAME=$(env_get POSTGRES_USERNAME); USER_NAME=${USER_NAME:-$(env_get POSTGRES_USER)}
DB_NAME=$(env_get POSTGRES_DATABASE); DB_NAME=${DB_NAME:-$(env_get POSTGRES_DB)}
PASSWORD=$(env_get POSTGRES_PASSWORD)
# -h 127.0.0.1 on purpose: the container's Unix-socket cluster is a different, empty one.
docker exec -e PGPASSWORD="$PASSWORD" "$PG_CONTAINER" psql -h 127.0.0.1 -U "$USER_NAME" -d "$DB_NAME" -At -c "$SQL"
