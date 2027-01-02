#!/usr/bin/env bash
# Run a command in a disposable clone with its own Postgres and Redis.
# Usage: throwaway.sh [--demo-env] <ref> <command> [args...]
# The clone, containers and volumes are removed on exit. The clone has no
# api/.env, so no real keys are used and the dev database is never touched.
# Every db-* target works inside it: see scripts/db-guard.sh.
set -euo pipefail

demo_env=0
if [ "${1:-}" = "--demo-env" ]; then demo_env=1; shift; fi
[ $# -ge 2 ] || { echo "usage: $0 [--demo-env] <ref> <command> [args...]" >&2; exit 2; }
ref=$1; shift

repo=$(git rev-parse --show-toplevel)
sha=$(git -C "$repo" rev-parse --verify "$ref^{commit}")
work=$(mktemp -d "${TMPDIR:-/tmp}/sweep.XXXXXX")
project="sweep-$$-${sha:0:7}"

cleanup() {
  if [ -f "$work/repo/.env.db" ]; then
    (cd "$work/repo" && COMPOSE_PROJECT_NAME=$project \
      docker compose --env-file .env.db down -v >/dev/null 2>&1) ||
      echo "WARNING: could not remove Compose project $project" >&2
  fi
  rm -rf "$work"
}
trap cleanup EXIT

git clone -q "$repo" "$work/repo"
cd "$work/repo"
git checkout -q "$sha"
git config --local todo-agent.disposable true

# Settings from the caller's shell must not leak into the throwaway stack.
unset POSTGRES_USER POSTGRES_PASSWORD POSTGRES_DB POSTGRES_HOST POSTGRES_PORT \
  REDIS_PASSWORD REDIS_PORT API_KEYS DUMP_PARSER

free_port() { python3 -I -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1])'; }
password=$(openssl rand -hex 16)
printf 'POSTGRES_USER=sweep\nPOSTGRES_PASSWORD=%s\nPOSTGRES_DB=todo_agent\nPOSTGRES_PORT=%s\nREDIS_PASSWORD=%s\nREDIS_PORT=%s\n' \
  "$password" "$(free_port)" "$password" "$(free_port)" >.env.db

export COMPOSE_PROJECT_NAME=$project
# Not `make db-up`: an older ref may have a guard that doesn't know this clone.
docker compose --env-file .env.db up -d --wait >/dev/null

# For hand checks against the app. Not for `make api-test`, which sets its own.
if [ "$demo_env" = 1 ]; then
  test_value() { (cd api && uv run python -c "from tests import keys; print(keys.$1)"); }
  CLERK_JWT_PUBLIC_KEY=$(test_value TEST_PUBLIC_PEM)
  CLERK_AUTHORIZED_PARTIES=$(test_value TEST_ORIGIN)
  CLERK_ALLOWED_USER_IDS=$(test_value OWNER_USER_ID)
  export CLERK_JWT_PUBLIC_KEY CLERK_AUTHORIZED_PARTIES CLERK_ALLOWED_USER_IDS
  export API_KEYS=sweep-key DUMP_PARSER=off
fi

"$@"
