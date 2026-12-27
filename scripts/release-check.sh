#!/usr/bin/env bash
# Release check (BE-125): every suite in 30 seconds, then a proof record.
#
# Infra, not app: lives beside release-records.sh and needs only bash,
# coreutils, perl (monotonic clock) and jq — no virtualenv, no GNU timeout
# (macOS has none): each step's deadline is enforced by a background
# watchdog that kills the step's whole process group.
#
# Steps, in order, from the repo root: make api-test, make web-test,
# make web-build. Only if all pass does it add a record to .deployreqs
# through release-records.sh (BE-124). The record is the only way to prove
# a version was tested; BE-127's push gate reads it.
#
# Steps run with POSTGRES_DB=todo_agent_release so a builder's test run and
# this run never delete each other's databases (conftest names them
# <POSTGRES_DB>_test_<worker>).
set -uo pipefail
# Job control: every background step gets its own process group on macOS,
# so kill -KILL -$pid reaches the step and all of its children.
set -m

LIMIT_SECONDS=30
RELEASE_DB=todo_agent_release
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

command -v jq >/dev/null || { echo "jq is required (brew install jq)" >&2; exit 1; }

now() { perl -MTime::HiRes=time -e 'printf "%.3f\n", time'; }
die() { echo "✗ $*" >&2; exit 1; }

START=$(now)
HEAD=$(git rev-parse HEAD)

[ -z "$(git status --porcelain)" ] || die "Working tree is dirty: commit or stash first."

# Stale or missing web packages: refuse early. Compare CONTENTS, not file
# times: switching branches rewrites package-lock.json without changing
# the installed packages, so an mtime check refuses a clean tree
# (BUG-004). A stale or missing marker falls back to the mtime check.
checksum_matches() {
  local marker=web/node_modules/.package-lock.sha1
  [ -f "$marker" ] || return 1
  [ "$(shasum -a 1 web/package-lock.json | awk '{print $1}')" = "$(cat "$marker")" ]
}
if [ ! -f web/node_modules/.package-lock.json ]; then
  die "web/node_modules is missing — run: cd web && npm ci"
fi
if ! checksum_matches; then
  # No usable marker yet: adopt the current contents if the installed
  # lockfile already agrees with the root one (npm ci copies it). The
  # marker is written only at record time, after the clean-tree check:
  # writing it now would itself dirty the tree (BUG-004).
  if cmp -s web/package-lock.json web/node_modules/.package-lock.json; then
    ADOPT_MARKER=1
  elif [ web/package-lock.json -nt web/node_modules/.package-lock.json ]; then
    die "web/node_modules is stale — run: cd web && npm ci"
  else
    ADOPT_MARKER=1
  fi
fi

STEP_PID=
WATCHDOG_PID=
cleanup() {
  [ -n "$WATCHDOG_PID" ] && kill "$WATCHDOG_PID" 2>/dev/null
  [ -n "$STEP_PID" ] && kill -KILL -"$STEP_PID" 2>/dev/null
  wait 2>/dev/null
}
trap cleanup EXIT

# run_step <name> <command…>
# Prints "<name>: <seconds>s". On failure or timeout prints the last 40
# lines of output and dies. The step runs in the background, so it gets
# its own process group; the watchdog kills that group at the deadline,
# taking every pytest worker and npm child with it.
run_step() {
  local name=$1; shift
  local remaining start elapsed rc
  remaining=$(echo "$LIMIT_SECONDS - ($(now) - $START)" | bc)
  [ "$(echo "$remaining > 0" | bc)" = 1 ] || die "$name: the 30 s budget is already spent."

  : > "$STEP_LOG"
  start=$(now)
  # shellcheck disable=SC2094
  env POSTGRES_DB="$RELEASE_DB" NO_COLOR=1 "$@" >"$STEP_LOG" 2>&1 &
  STEP_PID=$!
  (
    # Detached: no inherited stdout/stderr, or a pipeline like
    # `make release-check | cat` would wait for this sleep to finish
    # even after the run is done (BUG-004).
    exec >/dev/null 2>&1 </dev/null
    sleep "$remaining"
    kill -KILL -"$STEP_PID" 2>/dev/null
  ) &
  WATCHDOG_PID=$!
  wait "$STEP_PID"
  rc=$?
  kill "$WATCHDOG_PID" 2>/dev/null
  wait "$WATCHDOG_PID" 2>/dev/null
  WATCHDOG_PID=
  STEP_PID=
  elapsed=$(echo "$(now) - $start" | bc)
  printf '%s: %.1fs\n' "$name" "$elapsed"

  if [ "$rc" != 0 ]; then
    tail -n 40 "$STEP_LOG" >&2
    if [ "$rc" -gt 128 ]; then
      die "$name: stopped at the 30 s budget."
    fi
    die "$name failed (exit $rc)"
  fi
}

# Summaries, from the real tools' output. Anything other than passes
# (failed, errors, skipped, todo) is not a pass; no summary is not a pass.
api_summary() {
  local line counts passed not_passed
  line=$(grep -E '=+ .* in [0-9.]+s *=+ *$' "$STEP_LOG" | tail -n 1)
  [ -n "$line" ] || die "api-test: no pytest summary found."
  # Allow-list, not deny-list: only passed and warnings may appear.
  # xfailed, xpassed, deselected and anything pytest adds later all make
  # the run unclean (BUG-004).
  counts=$(printf '%s' "$line" | grep -oE '[0-9]+ [a-z]+')
  not_passed=$(printf '%s\n' "$counts" | awk '$2!="passed" && $2!="warnings"{s+=$1} END{print s+0}')
  passed=$(printf '%s\n' "$counts" | awk '$2=="passed"{s+=$1} END{print s+0}')
  [ "$passed" -gt 0 ] && [ "$not_passed" -eq 0 ] || die "api-test: not a clean pass."
  API_COUNT=$passed
}

web_summary() {
  local line counts passed not_passed
  # The Tests line, not Test Files.
  line=$(grep -E '^ *Tests  ' "$STEP_LOG" | tail -n 1)
  [ -n "$line" ] || die "web-test: no vitest summary found."
  counts=$(printf '%s' "$line" | grep -oE '[0-9]+ (passed|failed|skipped|todo)')
  passed=$(printf '%s\n' "$counts" | awk '$2=="passed"{s+=$1} END{print s+0}')
  not_passed=$(printf '%s\n' "$counts" | awk '$2!="passed"{s+=$1} END{print s+0}')
  [ "$passed" -gt 0 ] && [ "$not_passed" -eq 0 ] || die "web-test: not a clean pass."
  WEB_COUNT=$passed
}

STEP_LOG=$(mktemp)
run_step api-test make api-test
api_summary
run_step web-test make web-test
web_summary
run_step web-build make web-build
# The infra scripts' own tests gate the release too (BUG-004).
run_step infra-test make infra-test

TOTAL=$(echo "$(now) - $START" | bc)

# Nothing may have changed while the suites ran: the proof is for this
# exact tree, not for a commit or an edit that landed mid-run.
[ -z "$(git status --porcelain)" ] || die "Tree changed during the run — no record written."
[ "$(git rev-parse HEAD)" = "$HEAD" ] || die "HEAD moved during the run — no record written."

if [ "${ADOPT_MARKER:-0}" = 1 ]; then
  shasum -a 1 web/package-lock.json | awk '{print $1}' > web/node_modules/.package-lock.sha1
fi

TREE=$(git rev-parse 'HEAD^{tree}')
scripts/release-records.sh add "$TREE" "$HEAD" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  "$(printf '%.1f' "$TOTAL")" "$API_COUNT" "$WEB_COUNT"

printf '✓ Recorded %.7s: %s API tests, %s web tests, %.1f s\n' \
  "$HEAD" "$API_COUNT" "$WEB_COUNT" "$TOTAL"
