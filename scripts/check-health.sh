#!/usr/bin/env bash
# Production health check (BE-133): wakes the API, checks /ping, /health and
# /ready, and gives up only after 3 minutes, so a sleeping service — which
# needs about a minute to answer its first request — is not mistaken for an
# outage. Exit 0 while it is right, 1 when the deadline passes (Actions then
# emails me), 2 when the environment is wrong.
#
# Infra, not app: bash, curl and jq; no virtualenv. The address comes from
# the environment and is never printed: the workflow log is public, and
# strangers visiting a public Render URL would use up its free hours — so
# curl runs --silent without --show-error, and only its status line and
# body survive.
set -uo pipefail

DEADLINE_SECONDS="${DEADLINE_SECONDS:-180}"
PAUSE_SECONDS="${PAUSE_SECONDS:-10}"
CURL_MAX_SECONDS=90

for tool in curl jq; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "check-health: $tool is required but missing" >&2
    exit 1
  }
done

# The address is never repeated, not even in an error message.
API_URL="${PRODUCTION_API_URL:-}"
if [ -z "$API_URL" ]; then
  echo "PRODUCTION_API_URL is not set" >&2
  exit 2
fi
if ! [[ "$API_URL" =~ ^https://[^[:space:]]+$ ]]; then
  echo "PRODUCTION_API_URL must start with https:// and name a host" >&2
  exit 2
fi

BODY=$(mktemp)
trap 'rm -f "$BODY"' EXIT

# get <route> <max-time>: prints the status code, leaves the answer's body
# in $BODY. 000 stands for "no HTTP answer": curl's own error text is
# suppressed, so a failed request can not leak the host name.
get() {
  local status
  status=$(curl --silent -o "$BODY" --max-time "$2" -w '%{http_code}' "$API_URL$1")
  printf '%s' "${status:-000}"
}

problems=""

# wrong <route> <code>: one line-fragment naming the route and what happened;
# a body that is not JSON makes the route wrong, it does not crash the check.
wrong() {
  case "$2" in
    200) problems="${problems:+$problems, }$1: wrong body" ;;
    000) problems="${problems:+$problems, }$1: no answer" ;;
    *) problems="${problems:+$problems, }$1: HTTP $2" ;;
  esac
}

# is_json <jq filter>: is the current body JSON that satisfies the filter?
is_json() {
  jq -e "$1" "$BODY" >/dev/null 2>&1
}

deadline=$((SECONDS + DEADLINE_SECONDS))
try=0
while :; do
  try=$((try + 1))
  problems=""
  remaining=$((deadline - SECONDS))
  # One request is at most 90 seconds, or the time left, whichever is
  # smaller: a try never runs past the deadline.
  max_time=$((remaining > CURL_MAX_SECONDS ? CURL_MAX_SECONDS : remaining))
  [ "$max_time" -ge 1 ] || max_time=1

  # /ping: an exact answer proves the API is up.
  code=$(get /ping "$max_time")
  if ! is_json '.ping == "pong" and (keys == ["ping"])'; then
    wrong /ping "$code"
  fi

  # /health: running, with the version the API reports about itself.
  health_version=""
  code=$(get /health "$max_time")
  if [ "$code" = "200" ] && is_json '.status == "ok"'; then
    health_version=$(jq -r '.version // ""' "$BODY" 2>/dev/null)
  else
    wrong /health "$code"
  fi

  # /ready: the API can reach its database; anything else, even a message,
  # is wrong.
  code=$(get /ready "$max_time")
  if [ "$code" != "200" ]; then
    wrong /ready "$code"
  fi

  if [ -z "$problems" ]; then
    if [ -n "$health_version" ]; then
      echo "try $try: production healthy (version $health_version)"
    else
      echo "try $try: production healthy"
    fi
    exit 0
  fi
  echo "try $try:$problems"

  # Always stops at the deadline: the requests are capped by max_time, and
  # this check runs before any further wait.
  if [ "$SECONDS" -ge "$deadline" ]; then
    echo "check-health: production still wrong after $DEADLINE_SECONDS seconds" >&2
    exit 1
  fi
  sleep "$PAUSE_SECONDS"
done
