#!/usr/bin/env bash
# Release check (BE-125): every suite within one configurable budget,
# then a proof record. RELEASE_BUDGET_SECONDS defaults to 60; an unset
# variable may be supplied by the gitignored repo-root .env.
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

RELEASE_DB=todo_agent_release
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

die() { echo "✗ $*" >&2; exit 1; }

# An explicit environment value wins by not sourcing the file at all.
# An explicitly empty value is invalid, not a request for the default.
if [ "${RELEASE_BUDGET_SECONDS+x}" != x ] && [ -f "$ROOT/.env" ]; then
  # shellcheck source=/dev/null
  . "$ROOT/.env" || die "Cannot read $ROOT/.env."
fi
LIMIT_SECONDS="${RELEASE_BUDGET_SECONDS-60}"
if ! [[ "$LIMIT_SECONDS" =~ ^[1-9][0-9]{0,2}$ ]] ||
  [ "$LIMIT_SECONDS" -gt 600 ]; then
  die "RELEASE_BUDGET_SECONDS must be an integer from 1 to 600 seconds; got '$LIMIT_SECONDS'."
fi

command -v jq >/dev/null || { echo "jq is required (brew install jq)" >&2; exit 1; }

now() { perl -MTime::HiRes=time -e 'printf "%.3f\n", time'; }

START=$(now)
HEAD=$(git rev-parse HEAD)

[ -z "$(git status --porcelain)" ] || die "Working tree is dirty: commit or stash first."

# Stale or missing web packages: refuse early. Compare CONTENTS, not file
# times: switching branches rewrites package-lock.json without changing
# the installed packages, so an mtime check refuses a clean tree
# (BUG-004). npm's hidden lockfile has a different shape from the root
# one: no "" entry and platform-optional packages omitted. What proves
# "these packages match this lockfile" is that every package entry the
# hidden file lists is identical to the root lockfile's entry for the
# same path. Anything else — including a jq failure — fails closed.
packages_match() {
  jq -e -n \
    --slurpfile root web/package-lock.json \
    --slurpfile hidden web/node_modules/.package-lock.json '
      ($root[0].packages // {}) as $r
      | ($hidden[0].packages // {}) as $h
      | ($h | keys) as $paths
      | ($paths | length) > 0
        and all($paths[]; . as $p | ($r | has($p)) and $r[$p] == $h[$p])
    ' >/dev/null 2>&1
}
if [ ! -f web/node_modules/.package-lock.json ]; then
  die "web/node_modules is missing — run: cd web && npm ci"
fi
packages_match || die "web/node_modules does not match package-lock.json — run: cd web && npm ci"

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
  [ "$(echo "$remaining > 0" | bc)" = 1 ] || die "$name: the $LIMIT_SECONDS s budget is already spent."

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
      die "$name: stopped at the $LIMIT_SECONDS s budget."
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
  # Allow-list, not deny-list: only passed and warning(s) may appear.
  # pytest uses the singular for exactly one: "12 passed, 1 warning".
  # xfailed, xpassed, deselected and anything pytest adds later all make
  # the run unclean (BUG-004).
  counts=$(printf '%s' "$line" | grep -oE '[0-9]+ [a-z]+')
  not_passed=$(printf '%s\n' "$counts" | awk '$2!="passed" && $2!="warning" && $2!="warnings"{s+=$1} END{print s+0}')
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

TREE=$(git rev-parse 'HEAD^{tree}')
scripts/release-records.sh add "$TREE" "$HEAD" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  "$(printf '%.1f' "$TOTAL")" "$API_COUNT" "$WEB_COUNT" "$LIMIT_SECONDS"

printf '✓ Recorded %.7s: %s API tests, %s web tests, %.1f s (budget %s s)\n' \
  "$HEAD" "$API_COUNT" "$WEB_COUNT" "$TOTAL" "$LIMIT_SECONDS"
