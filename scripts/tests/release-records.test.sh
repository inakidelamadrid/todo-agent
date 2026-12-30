#!/usr/bin/env bash
# Tests for scripts/release-records.sh. Plain bash: one line per case,
# exit 1 if any case fails. No real store is touched: everything runs in
# a temporary directory.
set -uo pipefail

SCRIPT="$(cd "$(dirname "$0")/.." && pwd)/release-records.sh"
FAILURES=0
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

HEX_A=$(printf 'a%.0s' $(seq 40))
HEX_B=$(printf 'b%.0s' $(seq 40))

check() {
  local name=$1 expected=$2 actual=$3
  if [ "$expected" = "$actual" ]; then
    echo "ok   $name"
  else
    echo "FAIL $name: expected [$expected], got [$actual]"
    FAILURES=$((FAILURES + 1))
  fi
}

valid_line() {
  jq -cn --arg tree "$1" \
    '{tree:$tree, commit:"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", testedAt:"2026-12-28T18:04:11Z", durationSeconds:1.0, apiTests:1, webTests:1}'
}

# BUG-004 row 1: add on an unreadable store must fail and keep every record.
store="$WORK/store"
: > "$store"
for i in $(seq 1 10); do
  valid_line "$(printf '%040x' "$i")" >> "$store"
done
# jq exits 2 on a file it cannot open (chmod 000). That is the unreadable store.
cp "$store" "$WORK/bad-store"
chmod 000 "$WORK/bad-store"
"$SCRIPT" add "$HEX_A" "$HEX_B" "2026-12-28T18:04:11Z" 1.0 1 1 60 "$WORK/bad-store" >/dev/null 2>&1
rc=$?
check "add on unreadable store exits non-zero" "non-zero" "$([ $rc -ne 0 ] && echo non-zero || echo zero)"
chmod 644 "$WORK/bad-store"
check "unreadable store keeps its 10 records" "10" "$(wc -l < "$WORK/bad-store" | tr -d ' ')"

# BUG-004 row 2: get must not interpolate its argument into the jq filter.
injected=$("$SCRIPT" get 'x" or true or "' "$store" 2>/dev/null)
check "get with a crafted tree returns nothing" "" "$injected"
"$SCRIPT" get 'x" or true or "' "$store" >/dev/null 2>&1
check "get with a crafted tree exits non-zero" "non-zero" "$([ $? -ne 0 ] && echo non-zero || echo zero)"
check "record without budgetSeconds still reads" "1" "$("$SCRIPT" get "$(printf '%040x' 3)" "$store" | wc -l | tr -d ' ')"

for budget in 0 601 abc; do
  "$SCRIPT" add "$HEX_A" "$HEX_B" "2026-12-28T18:04:11Z" 1.0 1 1 "$budget" "$WORK/invalid-$budget" >/dev/null 2>&1
  check "invalid budget $budget refuses a new record" "non-zero" "$([ $? -ne 0 ] && echo non-zero || echo zero)"
  check "invalid budget $budget writes no store" "absent" "$([ -f "$WORK/invalid-$budget" ] && echo present || echo absent)"
done

# Regression: the normal add path still works.
"$SCRIPT" add "$HEX_A" "$HEX_B" "2026-12-28T18:04:11Z" 1.0 1 1 60 "$store"
check "normal add still writes" "1" "$("$SCRIPT" get "$HEX_A" "$store" | wc -l | tr -d ' ')"
check "new record stores its budget" "60" "$("$SCRIPT" get "$HEX_A" "$store" | jq -r '.budgetSeconds')"

echo
if [ "$FAILURES" -gt 0 ]; then
  echo "release-records: $FAILURES case(s) failed"
  exit 1
fi
echo "release-records: all cases passed"
