#!/usr/bin/env bash
# Tests for scripts/check-health.sh (BE-133). Plain bash: one line per
# case, exit 1 if any case fails. The network is never touched: a fake
# curl stands first on PATH and answers from state files the test
# rewrites, and the deadline is a few seconds.
#
# The made-up address api.test must never appear in the script's output;
# the runner checks every case for it, including the cases where curl
# fails.
set -uo pipefail

SCRIPT="$(cd "$(dirname "$0")/.." && pwd)/check-health.sh"
FAILURES=0
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
mkdir "$WORK/bin" "$WORK/state"
URL="https://api.test"

# The fake curl emulates the one use the script makes: -o <file> -w
# '%{http_code}' <url>. Per call it bumps $state/count, and while the
# count is at most $state/fail_until it answers 000 with no body (a dead
# API). After that it answers per $state/<route>: first line the status
# code, the rest the body. No route file means the healthy answer.
FAKE="$WORK/bin/curl"
{
  echo '#!/bin/sh'
  echo 'count_file="$STATE_DIR/count"'
  echo 'calls=$(( $(cat "$count_file" 2>/dev/null || echo 0) + 1 ))'
  echo 'echo "$calls" > "$count_file"'
  echo 'out_file=""'
  echo 'prev=""'
  echo 'for arg in "$@"; do'
  echo '  if [ "$prev" = "-o" ]; then out_file="$arg"; fi'
  echo '  prev="$arg"'
  echo 'done'
  echo '[ -f "$STATE_DIR/fail_until" ] || echo 0 > "$STATE_DIR/fail_until"'
  echo 'if [ "$calls" -le "$(cat "$STATE_DIR/fail_until")" ]; then'
  echo '  printf 000'
  echo '  exit 7'
  echo 'fi'
  echo 'route=""'
  echo 'case "$*" in'
  echo '  *"/ping"*) route=ping ;;'
  echo '  *"/health"*) route=health ;;'
  echo '  *"/ready"*) route=ready ;;'
  echo 'esac'
  echo '[ -n "$route" ] || { printf 000; exit 7; }'
  echo 'code=200'
  echo 'body='\''{"ping":"pong"}'\'''
  echo 'if [ "$route" = health ]; then'
  echo '  body='\''{"status":"ok","version":"1.2.3"}'\'''
  echo 'elif [ "$route" = ready ]; then'
  echo '  body='\''{"ready":true}'\'''
  echo 'fi'
  # A route file, when present, replaces the healthy answer: first line
  # the code, the rest the body.
  echo 'if [ -f "$STATE_DIR/$route" ]; then'
  echo '  code=$(head -n 1 "$STATE_DIR/$route")'
  echo '  body=$(tail -n +2 "$STATE_DIR/$route" | tr -d "\n")'
  echo 'fi'
  echo '[ -n "$out_file" ] && printf %s "$body" > "$out_file"'
  echo 'printf %s "$code"'
  echo 'exit 0'
} > "$FAKE"
chmod +x "$FAKE"

check() {
  local name=$1 expected=$2 actual=$3
  if [ "$expected" = "$actual" ]; then
    echo "ok   $name"
  else
    echo "FAIL $name: expected [$expected], got [$actual]"
    FAILURES=$((FAILURES + 1))
  fi
}

# run <name> <deadline> <expected rc>: runs the script with the fake curl
# and checks the exit code, the absence of the address, and that a passing
# run names the version.
run() {
  local name=$1 deadline=$2 expected_rc=$3 out rc
  out="$(PATH="$WORK/bin:$PATH" STATE_DIR="$WORK/state" \
    PRODUCTION_API_URL="$URL" \
    DEADLINE_SECONDS="$deadline" PAUSE_SECONDS=1 \
    "$SCRIPT" 2>&1)"
  rc=$?
  check "$name (exit code)" "$expected_rc" "$rc"
  if printf '%s' "$out" | grep -q 'api\.test'; then
    echo "FAIL $name: printed the address"
    FAILURES=$((FAILURES + 1))
  fi
  printf '%s\n' "$out" > "$WORK/out"
}

# clear_state: a healthy API that answers at once.
clear_state() {
  echo 0 > "$WORK/state/fail_until"
  rm -f "$WORK/state/ping" "$WORK/state/health" "$WORK/state/ready" "$WORK/state/count"
}

# ── All good: exits 0 and prints the version ─────────────────────────────
clear_state
run "all good passes" 5 0
check "all good prints the version" 1 "$(grep -c 'version 1\.2\.3' "$WORK/out")"

# ── Each wrong route is named ────────────────────────────────────────────
clear_state
printf '%s\n' '200' '{"ping":"no"}' > "$WORK/state/ping"
printf '%s\n' '200' '{"status":"unavailable"}' > "$WORK/state/health"
printf '%s\n' '503' '{"ready":false}' > "$WORK/state/ready"
run "wrong routes are named" 1 1
grep -q 'ping' "$WORK/out"; check "names /ping" 0 $?
grep -q 'health' "$WORK/out"; check "names /health" 0 $?
grep -q 'ready' "$WORK/out"; check "names /ready" 0 $?
grep -q 'HTTP 503' "$WORK/out"; check "names the 503 code" 0 $?

# A body that is not JSON is a problem, not a crash.
clear_state
printf '%s\n' '200' '<html>down</html>' > "$WORK/state/ping"
run "a non-JSON body is a problem" 1 1
grep -q 'ping: wrong body' "$WORK/out"; check "names the bad body" 0 $?

# ── A slow wake-up is not a failure ───────────────────────────────────────
# The fake fails the first two full attempts (2 × 3 calls), then passes.
clear_state
echo 6 > "$WORK/state/fail_until"
run "slow wake-up passes" 20 0
check "slow wake-up prints the version" 1 "$(grep -c 'version 1\.2\.3' "$WORK/out")"
check "slow wake-up names no route" 1 "$(grep -c '^try 2:' "$WORK/out")"

# ── It gives up after the deadline ────────────────────────────────────────
clear_state
echo 999999 > "$WORK/state/fail_until"
run "dead API gives up" 1 1
check "give up says so" 1 "$(grep -c 'still wrong after 1 second' "$WORK/out")"

# ── A plain http:// address is refused with exit 2 ────────────────────────
clear_state
rm -f "$WORK/state/count"
out="$(PATH="$WORK/bin:$PATH" PRODUCTION_API_URL=http://api.test \
  DEADLINE_SECONDS=5 PAUSE_SECONDS=1 "$SCRIPT" 2>&1)"
check "plain http refused" 2 $?
check "refusal repeats no value" 0 "$(printf '%s' "$out" | grep -c 'api\.test')"
check "refusal makes no request" 0 "$([ -f "$WORK/state/count" ] && echo 1 || echo 0)"

# ── A missing address is refused with exit 2 ──────────────────────────────
out="$(env -u PRODUCTION_API_URL PATH="$WORK/bin:$PATH" \
  DEADLINE_SECONDS=5 "$SCRIPT" 2>&1)"
check "missing address refused" 2 $?
check "refusal names the variable" 1 "$(printf '%s' "$out" | grep -c 'PRODUCTION_API_URL is not set')"

# ── The workflow file: least permissions, no key, the switch ─────────────
WF="$(cd "$(dirname "$SCRIPT")/.." && pwd)/.github/workflows/production-health.yml"
if [ -f "$WF" ]; then
  grep -q 'cron: "23 \* \* \* \*"' "$WF"
  check "workflow runs at minute 23" 0 $?
  grep -q 'workflow_dispatch' "$WF"
  check "workflow can run by hand" 0 $?
  grep -q "vars.PRODUCTION_HEALTH_ENABLED == 'true'" "$WF"
  check "workflow respects the switch" 0 $?
  grep -q 'contents: read' "$WF"
  check "workflow has least permissions" 0 $?
  grep -q 'timeout-minutes: 6' "$WF"
  check "workflow has a timeout" 0 $?
  grep -q 'secrets.PRODUCTION_API_URL' "$WF"
  check "workflow reads the secret" 0 $?
  grep -q 'API_KEY\|api_key\|apiKey' "$WF"
  check "workflow holds no key" 1 $?
else
  echo "FAIL workflow file is missing"
  FAILURES=$((FAILURES + 1))
fi

echo
if [ "$FAILURES" -gt 0 ]; then
  echo "check-health: $FAILURES case(s) failed"
  exit 1
fi
echo "check-health: all cases passed"
