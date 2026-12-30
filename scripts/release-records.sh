#!/usr/bin/env bash
# Store of passing test runs in .deployreqs (BE-124).
#
# Infra, not app: this lives outside the backend tree and needs only bash
# and jq, so a git hook can call it without the project's virtualenv.
# One compact JSON object per line, newest last, never more than 10.
# A git *tree* hash keys the store: two commits with the same files share
# the same tree, so "was this code tested?" is answerable per file
# contents, not per commit message.
#
# Commands:
#   list [file]  — every valid record (damaged lines are skipped, never proof)
#   get <tree> [file] — one record matching tree, or nothing
#   add <tree> <commit> <testedAt> <durationSeconds> <apiTests> <webTests> <budgetSeconds> [file]
#                  — replace any older record with the same tree, append, trim
#
# Writes go through a temporary file + mv so an interrupted write can never
# leave half a store for the push gate to trust. A damaged existing file is
# an error, not something to silently overwrite.
set -euo pipefail

MAX_RECORDS=10
STORE="$(cd "$(dirname "$0")/.." && pwd)/.deployreqs"

command -v jq >/dev/null || { echo "jq is required (brew install jq)" >&2; exit 1; }

# Valid record: 40 lowercase hex tree/commit, strict UTC stamp, duration a
# number, counts positive integers. budgetSeconds is absent from older
# records, so its validation below applies only when adding a new one.
VALID_RECORD='
  type == "object"
  and (.tree | type == "string" and test("^[0-9a-f]{40}$"))
  and (.commit | type == "string" and test("^[0-9a-f]{40}$"))
  and (.testedAt | type == "string"
       and test("^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$"))
  and (.durationSeconds | type == "number")
  and (.apiTests | type == "number" and floor == . and . > 0)
  and (.webTests | type == "number" and floor == . and . > 0)
'

VALID_NEW_RECORD="${VALID_RECORD}
  and (.budgetSeconds | type == \"number\" and floor == . and . >= 1 and . <= 600)
"

list_records() {
  local file=$1
  [ -f "$file" ] || return 0
  # fromjson skips a damaged line; the filter drops the malformed objects.
  # An unreadable file must be an error, never an empty store: add would
  # otherwise replace every record with the new one (BUG-004).
  jq -cR "fromjson? | select(. != null) | select(${VALID_RECORD})" "$file" || return 1
}

case "${1:-}" in
  list)
    file=${2:-$STORE}
    list_records "$file"
    ;;
  get)
    tree=${2:?"usage: release-records get <tree> [file]"}
    file=${3:-$STORE}
    [[ "$tree" =~ ^[0-9a-f]{40}$ ]] || { echo "tree must be 40 lowercase hex characters" >&2; exit 1; }
    list_records "$file" | jq -c --arg tree "$tree" 'select(.tree == $tree)'
    ;;
  add)
    tree=${2:?"usage: release-records add <tree> <commit> <testedAt> <durationSeconds> <apiTests> <webTests> <budgetSeconds> [file]"}
    commit=${3:?missing commit}
    tested_at=${4:?missing testedAt}
    duration=${5:?missing durationSeconds}
    api_tests=${6:?missing apiTests}
    web_tests=${7:?missing webTests}
    budget=${8:?missing budgetSeconds}
    file=${9:-$STORE}
    # A valid-looking new record, built by jq, is the only way in.
    record=$(jq -cn \
      --arg tree "$tree" --arg commit "$commit" --arg testedAt "$tested_at" \
      --argjson durationSeconds "$duration" \
      --argjson apiTests "$api_tests" --argjson webTests "$web_tests" \
      --argjson budgetSeconds "$budget" \
      "{tree: \$tree, commit: \$commit, testedAt: \$testedAt, durationSeconds: \$durationSeconds, apiTests: \$apiTests, webTests: \$webTests, budgetSeconds: \$budgetSeconds} | if (${VALID_NEW_RECORD}) then . else error(\"invalid record\") end")
    # Read the old store FIRST: if that fails, stop. set -e doesn't
    # propagate out of a command substitution, so the check is explicit.
    old=$(list_records "$file") || {
      echo "cannot read existing store $file — refusing to replace it" >&2
      exit 1
    }
    # Same-tree replacement, then append, then keep the newest 10.
    kept=$( (printf '%s\n' "$old" | jq -c --arg tree "$tree" 'select(.tree != $tree)'; echo "$record") | tail -n "$MAX_RECORDS")
    tmp="${file}.tmp"
    printf '%s\n' "$kept" > "$tmp"
    mv "$tmp" "$file"
    ;;
  *)
    echo "usage: release-records {list|get|add} … (see header)" >&2
    exit 1
    ;;
esac
