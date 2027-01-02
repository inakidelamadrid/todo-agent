#!/usr/bin/env bash
# Tests for scripts/db-guard.sh and the make targets behind it, with made-up
# settings and a stand-in for docker. Never touches the real containers.
set -uo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/repo/scripts" "$tmp/bin" "$tmp/home"
cp "$root/Makefile" "$tmp/repo/"
cp "$root/scripts/db-guard.sh" "$tmp/repo/scripts/"
printf '#!/bin/sh\necho "$@" >> "%s/docker-ran"\n' "$tmp" > "$tmp/bin/docker"
chmod +x "$tmp/bin/docker"
export PATH="$tmp/bin:$PATH" HOME="$tmp/home"
unset GIT_DIR GIT_WORK_TREE COMPOSE_PROJECT_NAME
cd "$tmp/repo" && git init -q . || exit 1
failures=0

report() { # <name> <ok: 0 or 1>
  if [ "$2" -eq 0 ]; then echo "✓ db-guard: $1"
  else echo "✗ db-guard: $1"; failures=$((failures + 1)); fi
}

good="POSTGRES_USER=u
POSTGRES_PASSWORD=s3cret-pg
POSTGRES_DB=d
POSTGRES_PORT=5432
REDIS_PASSWORD=s3cret-redis
REDIS_PORT=6379"

# check_env <name> <pass|refuse> <file content>
check_env() {
  printf '%s' "$3" > .env.db
  local out got=pass
  out="$(scripts/db-guard.sh env .env.db 2>&1)" || got=refuse
  [ "$got" = "$2" ] && ! printf '%s' "$out" | grep -q s3cret
  report "env: $1" $?
}

check_env "complete file" pass "$good"
check_env "empty file" refuse ""
for name in POSTGRES_USER POSTGRES_PASSWORD POSTGRES_DB POSTGRES_PORT REDIS_PASSWORD REDIS_PORT; do
  check_env "no $name" refuse "$(printf '%s\n' "$good" | grep -v "^$name=")"
  check_env "blank $name" refuse "$(printf '%s\n' "$good" | sed "s/^$name=.*/$name=  /")"
done
check_env "change-me password" refuse "$(printf '%s\n' "$good" | sed 's/s3cret-pg/change-me/')"
check_env "port is not a number" refuse "$(printf '%s\n' "$good" | sed 's/5432/abc/')"
rm -f .env.db
! scripts/db-guard.sh env .env.db >/dev/null 2>&1; report "env: no file" $?

# check_make <name> <ran|refused> <target>: did docker run?
check_make() {
  rm -f "$tmp/docker-ran"
  local got=refused status=0
  echo no | make "$3" >/dev/null 2>&1 || status=$?
  [ ! -f "$tmp/docker-ran" ] || got=ran
  [ "$got" = "$2" ] && { [ "$got" = ran ] || [ "$status" -ne 0 ]; }
  report "make $3: $1" $?
}

printf '%s\n' "$good" > .env.db
guarded="db-up db-down db-restart db-reset db-status db-logs db-psql db-redis-cli db-backup db-test-create db-test-reset"
for target in $guarded; do
  check_make "refused outside the director's clone" refused "$target"
done
git config --global todo-agent.release true
check_make "a global setting is not enough" refused db-up
git config --global --unset todo-agent.release

# A disposable clone needs its mark and its own Compose project, never one alone.
COMPOSE_PROJECT_NAME=sweep-1-abc check_make "a sweep project name alone is not enough" refused db-up
git config --global todo-agent.disposable true
COMPOSE_PROJECT_NAME=sweep-1-abc check_make "a global disposable mark is not enough" refused db-up
git config --global --unset todo-agent.disposable
git config --local todo-agent.disposable true
check_make "the disposable mark alone is not enough" refused db-up
for project in todo-agent sweep- other; do
  COMPOSE_PROJECT_NAME=$project check_make "refused for the project '$project'" refused db-down
done
for target in $guarded; do
  [ "$target" = db-reset ] ||  # answering "no" never reaches docker
    COMPOSE_PROJECT_NAME=sweep-1-abc check_make "runs in a disposable clone" ran "$target"
done
git config --local --unset todo-agent.disposable

git config --local todo-agent.release true
for target in db-up db-down db-restart db-status db-psql; do
  check_make "runs for the director" ran "$target"
done
: > .env.db
check_make "an empty file is refused for the director too" refused db-up
check_make "nothing is stopped when the file is bad" refused db-restart

[ "$failures" -eq 0 ]
