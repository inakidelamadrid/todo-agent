#!/usr/bin/env bash
# Guards for the shared Postgres and Redis containers.
#
#   db-guard.sh env <file>   the env file holds every required setting
#   db-guard.sh director     this clone may change the database setup
#
# Every clone shares the same containers, so one clone with a bad .env.db
# breaks the others. Only the director's clone (todo-agent) may create, stop
# or delete them. It is the clone with the local git setting
# todo-agent.release=true, the same mark the push gate uses.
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

# --local: a global setting can never turn this on.
check_director() {
  [ "$(git config --local --type=bool --get todo-agent.release 2>/dev/null)" = true ] && return 0
  echo "✗ Only the director (the todo-agent clone) may change the database setup." >&2
  echo "  The backend, frontend and reviewer clones share its containers. Ask the director." >&2
  return 1
}

case "${1:-}" in
  env) check_env "${2:?env file required}" ;;
  director) check_director ;;
  *) echo "usage: db-guard.sh env <file> | director" >&2; exit 2 ;;
esac
