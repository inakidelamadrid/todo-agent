#!/usr/bin/env bash
# Guards for the shared Postgres and Redis containers.
#
#   db-guard.sh env <file>   the env file holds every required setting
#   db-guard.sh director     this clone may run the db-* targets
#
# Every clone shares the same containers, so one clone with a bad .env.db
# breaks the others. The db-* targets run in two places only:
#
#   - the director's clone (todo-agent): the one with the local git setting
#     todo-agent.release=true, the same mark the push gate uses
#   - a disposable clone made by the sweep's throwaway.sh, on its own
#     containers: local git setting todo-agent.disposable=true AND a
#     COMPOSE_PROJECT_NAME starting with "sweep-". The name keeps Compose away
#     from the shared project, todo-agent.
#
# Fails closed, and never prints a value.
set -u

REQUIRED="POSTGRES_USER POSTGRES_PASSWORD POSTGRES_DB POSTGRES_PORT REDIS_PASSWORD REDIS_PORT"

# The last value of a setting in a file, without surrounding spaces.
value_of() {
  sed -n "s/^$2=//p" "$1" | tail -n 1 | sed 's/^[[:space:]]*//; s/[[:space:]]*$//'
}

check_env() {
  local file="$1" name value status=0
  if [ ! -f "$file" ] || [ ! -r "$file" ]; then
    echo "✗ $file not found or not readable." >&2
    echo "  Ask the director for it, or copy .env.db.example and set both passwords." >&2
    return 1
  fi
  for name in $REQUIRED; do
    value="$(value_of "$file" "$name")"
    case "$name:$value" in
      *: | *:\"\" | *:\'\')
        echo "✗ $name in $file is missing or empty." >&2; status=1 ;;
      *_PASSWORD:change-me)
        echo "✗ $name in $file is still 'change-me'. Choose a real password." >&2; status=1 ;;
      *_PORT:*[!0-9]*)
        echo "✗ $name in $file must be a number." >&2; status=1 ;;
    esac
  done
  return "$status"
}

# --local: a global setting can never turn these on.
has_mark() {
  [ "$(git config --local --type=bool --get "todo-agent.$1" 2>/dev/null)" = true ]
}

is_disposable() {
  case "${COMPOSE_PROJECT_NAME:-}" in
    sweep-?*) has_mark disposable ;;
    *) return 1 ;;
  esac
}

check_director() {
  has_mark release && return 0
  is_disposable && return 0
  echo "✗ Only the director (the todo-agent clone) may run the db-* commands." >&2
  echo "  The other clones share its containers. Ask the director." >&2
  echo "  Reviewer: run it through .claude/skills/sweep/scripts/throwaway.sh." >&2
  return 1
}

case "${1:-}" in
  env) check_env "${2:?env file required}" ;;
  director) check_director ;;
  *) echo "usage: db-guard.sh env <file> | director" >&2; exit 2 ;;
esac
