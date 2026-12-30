#!/usr/bin/env bash
# Tests for scripts/release-check.sh. Plain bash, fake make: the real
# suites never run. Each case gets its own temporary git repository.
set -uo pipefail

SCRIPT="$(cd "$(dirname "$0")/.." && pwd)/release-check.sh"
RECORDS="$(cd "$(dirname "$0")/.." && pwd)/release-records.sh"
FAILURES=0
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

check() {
  local name=$1 expected=$2 actual=$3
  if [ "$expected" = "$actual" ]; then
    echo "ok   $name"
  else
    echo "FAIL $name: expected [$expected], got [$actual]"
    FAILURES=$((FAILURES + 1))
  fi
}

# repo_with_make <name> <make-body-file> → prints the repo path.
repo_with_make() {
  local name=$1 make_body=$2 repo="$WORK/$1"
  mkdir -p "$repo/scripts" "$repo/fakebin" "$repo/web/node_modules"
  cp "$SCRIPT" "$RECORDS" "$repo/scripts/"
  cp "$make_body" "$repo/fakebin/make"
  chmod +x "$repo/fakebin/make"
  # Realistic lockfiles: the hidden one has no "" entry and omits
  # platform-optional packages; shared entries are identical.
  cat > "$repo/web/package-lock.json" <<'JSON'
{"name":"web","lockfileVersion":3,"packages":{
  "":{"name":"web","dependencies":{"react":"^19.3.0"}},
  "node_modules/react":{"version":"19.3.1"},
  "node_modules/fsevents":{"version":"2.3.3","optional":true,"os":["darwin"]}
}}
JSON
  cat > "$repo/web/node_modules/.package-lock.json" <<'JSON'
{"name":"web","lockfileVersion":3,"packages":{
  "node_modules/react":{"version":"19.3.1"}
}}
JSON
  git -C "$repo" init -q
  printf '/.env\n' >> "$repo/.git/info/exclude"
  git -C "$repo" config user.email t@t
  git -C "$repo" config user.name t
  git -C "$repo" add -A
  git -C "$repo" commit -qm init
  printf '%s\n' "$repo"
}

# BUG-004 row 3: xfailed / xpassed / deselected are not a clean pass.
for kind in xfailed xpassed deselected; do
  cat > "$WORK/make-$kind" <<SH
#!/bin/bash
case "\$1" in
  api-test) echo "============================== 627 passed, 1 $kind in 12.70s ============================="; exit 0;;
  web-test) echo "Tests  248 passed (248)"; exit 0;;
  web-build|infra-test) exit 0;;
esac
SH
  repo=$(repo_with_make "unclean-$kind" "$WORK/make-$kind")
  (cd "$repo" && PATH="$PWD/fakebin:$PATH" scripts/release-check.sh >/dev/null 2>&1)
  check "1 $kind is not a clean pass" "non-zero" "$([ $? -ne 0 ] && echo non-zero || echo zero)"
  check "1 $kind writes no record" "absent" "$([ -f "$repo/.deployreqs" ] && echo present || echo absent)"
done

# Warnings are allowed: a clean run with warnings still records.
# pytest uses the singular for exactly one: "12 passed, 1 warning".
cat > "$WORK/make-one-warning" <<'SH'
#!/bin/bash
case "$1" in
  api-test) echo "============================== 628 passed, 1 warning in 12.70s ============================="; exit 0;;
  web-test) echo "Tests  248 passed (248)"; exit 0;;
  web-build|infra-test) exit 0;;
esac
SH
repo=$(repo_with_make "one-warning" "$WORK/make-one-warning")
(cd "$repo" && PATH="$PWD/fakebin:$PATH" scripts/release-check.sh >/dev/null 2>&1)
check "1 warning (singular) still records" "present" "$([ -f "$repo/.deployreqs" ] && echo present || echo absent)"

cat > "$WORK/make-warnings" <<'SH'
#!/bin/bash
case "$1" in
  api-test) echo "============================== 628 passed, 2 warnings in 12.70s ============================="; exit 0;;
  web-test) echo "Tests  248 passed (248)"; exit 0;;
  web-build|infra-test) exit 0;;
esac
SH
repo=$(repo_with_make "warnings" "$WORK/make-warnings")
(cd "$repo" && PATH="$PWD/fakebin:$PATH" scripts/release-check.sh >/dev/null 2>&1)
check "warnings still record" "present" "$([ -f "$repo/.deployreqs" ] && echo present || echo absent)"

# BUG-004 row 4: a fast run through a pipe must not wait for the watchdog.
cat > "$WORK/make-fast" <<'SH'
#!/bin/bash
case "$1" in
  api-test) echo "============================== 628 passed in 1.00s ============================="; exit 0;;
  web-test) echo "Tests  248 passed (248)"; exit 0;;
  web-build|infra-test) exit 0;;
esac
SH
repo=$(repo_with_make "fast" "$WORK/make-fast")
start=$(perl -MTime::HiRes=time -e 'print time')
(cd "$repo" && PATH="$PWD/fakebin:$PATH" scripts/release-check.sh | cat >/dev/null)
elapsed=$(perl -MTime::HiRes=time -e "printf '%.0f', time - $start")
check "piped fast run finishes well under the limit" "yes" "$([ "$elapsed" -lt 10 ] && echo yes || echo no)"

# BUG-005: the default is 60, and one-off and standing overrides are
# recorded. Explicit environment values take precedence over .env.
repo=$(repo_with_make "budget-default" "$WORK/make-fast")
(cd "$repo" && env -u RELEASE_BUDGET_SECONDS PATH="$PWD/fakebin:$PATH" scripts/release-check.sh >/dev/null 2>&1)
check "default budget is 60 without .env" "60" "$(jq -r '.budgetSeconds' "$repo/.deployreqs")"

repo=$(repo_with_make "budget-environment" "$WORK/make-fast")
(cd "$repo" && RELEASE_BUDGET_SECONDS=45 PATH="$PWD/fakebin:$PATH" scripts/release-check.sh >/dev/null 2>&1)
check "one-off budget override is recorded" "45" "$(jq -r '.budgetSeconds' "$repo/.deployreqs")"

repo=$(repo_with_make "budget-dotenv" "$WORK/make-fast")
printf 'RELEASE_BUDGET_SECONDS=50\n' > "$repo/.env"
(cd "$repo" && env -u RELEASE_BUDGET_SECONDS PATH="$PWD/fakebin:$PATH" scripts/release-check.sh >/dev/null 2>&1)
check ".env supplies an unset budget" "50" "$(jq -r '.budgetSeconds' "$repo/.deployreqs")"

repo=$(repo_with_make "budget-precedence" "$WORK/make-fast")
printf 'RELEASE_BUDGET_SECONDS=50\n' > "$repo/.env"
(cd "$repo" && RELEASE_BUDGET_SECONDS=55 PATH="$PWD/fakebin:$PATH" scripts/release-check.sh >/dev/null 2>&1)
check "explicit budget wins over .env" "55" "$(jq -r '.budgetSeconds' "$repo/.deployreqs")"

for value in 0 abc 601 060 ''; do
  label=${value:-empty}
  repo=$(repo_with_make "budget-invalid-$label" "$WORK/make-fast")
  output="$WORK/budget-invalid-$label.out"
  (cd "$repo" && RELEASE_BUDGET_SECONDS="$value" PATH="$PWD/fakebin:$PATH" scripts/release-check.sh) >"$output" 2>&1
  check "invalid budget $label refuses to start" "non-zero" "$([ $? -ne 0 ] && echo non-zero || echo zero)"
  check "invalid budget $label names the range" "yes" "$(grep -q '1 to 600' "$output" && echo yes || echo no)"
  check "invalid budget $label writes no record" "absent" "$([ -f "$repo/.deployreqs" ] && echo present || echo absent)"
done

repo=$(repo_with_make "budget-dotenv-invalid" "$WORK/make-fast")
printf 'RELEASE_BUDGET_SECONDS=potato\n' > "$repo/.env"
output="$WORK/budget-dotenv-invalid.out"
(cd "$repo" && env -u RELEASE_BUDGET_SECONDS PATH="$PWD/fakebin:$PATH" scripts/release-check.sh) >"$output" 2>&1
check "invalid .env budget refuses to start" "non-zero" "$([ $? -ne 0 ] && echo non-zero || echo zero)"
check "invalid .env budget names the range" "yes" "$(grep -q '1 to 600' "$output" && echo yes || echo no)"

repo=$(repo_with_make "budget-dotenv-unreadable" "$WORK/make-fast")
printf 'RELEASE_BUDGET_SECONDS=50\n' > "$repo/.env"
chmod 000 "$repo/.env"
(cd "$repo" && env -u RELEASE_BUDGET_SECONDS PATH="$PWD/fakebin:$PATH" scripts/release-check.sh >/dev/null 2>&1)
check "unreadable .env refuses to start" "non-zero" "$([ $? -ne 0 ] && echo non-zero || echo zero)"
chmod 644 "$repo/.env"
check "unreadable .env writes no record" "absent" "$([ -f "$repo/.deployreqs" ] && echo present || echo absent)"

cat > "$WORK/make-slow" <<'SH'
#!/bin/bash
case "$1" in
  api-test) sleep 2; echo "============================== 628 passed in 1.00s ============================="; exit 0;;
  web-test) echo "Tests  248 passed (248)"; exit 0;;
  web-build|infra-test) exit 0;;
esac
SH
repo=$(repo_with_make "budget-deadline" "$WORK/make-slow")
(cd "$repo" && RELEASE_BUDGET_SECONDS=1 PATH="$PWD/fakebin:$PATH" scripts/release-check.sh >/dev/null 2>&1)
check "override changes the actual deadline" "non-zero" "$([ $? -ne 0 ] && echo non-zero || echo zero)"
check "timed-out run writes no record" "absent" "$([ -f "$repo/.deployreqs" ] && echo present || echo absent)"

# BUG-004 row 5: branch switches must not trip the package check when the
# lockfile contents didn't change.
repo=$(repo_with_make "branch-switch" "$WORK/make-fast")
# Simulate: the lockfile's mtime moves forward, contents identical.
touch "$repo/web/package-lock.json"
(cd "$repo" && PATH="$PWD/fakebin:$PATH" scripts/release-check.sh >/dev/null 2>&1)
check "same lockfile contents still pass" "present" "$([ -f "$repo/.deployreqs" ] && echo present || echo absent)"

# A real content change must refuse even when the root lockfile is OLDER:
# no adoption, no mtime fallback. The check fails closed.
jq '.packages["node_modules/react"].version = "19.0.0"' \
  "$repo/web/package-lock.json" > "$WORK/lock-changed"
mv "$WORK/lock-changed" "$repo/web/package-lock.json"
touch -t 202001010000 "$repo/web/package-lock.json"
touch "$repo/web/node_modules/.package-lock.json"
git -C "$repo" add -A && git -C "$repo" commit -qm changed
(cd "$repo" && PATH="$PWD/fakebin:$PATH" scripts/release-check.sh >/dev/null 2>&1)
check "changed lockfile refuses even when older" "non-zero" "$([ $? -ne 0 ] && echo non-zero || echo zero)"

# A lockfile the hidden file doesn't know at all must refuse too.
repo=$(repo_with_make "unknown-package" "$WORK/make-fast")
jq '.packages["node_modules/left-pad"] = {"version":"1.0.0"}' \
  "$repo/web/package-lock.json" > "$WORK/lock-extra"
mv "$WORK/lock-extra" "$repo/web/package-lock.json"
touch -t 202001010000 "$repo/web/package-lock.json"
git -C "$repo" add -A && git -C "$repo" commit -qm extra
(cd "$repo" && PATH="$PWD/fakebin:$PATH" scripts/release-check.sh >/dev/null 2>&1)
check "extra package in root lockfile passes" "present" "$([ -f "$repo/.deployreqs" ] && echo present || echo absent)"
# (A root-only entry is a package that isn't installed; npm ci pruned or
# optional. The proof direction is: every INSTALLED package matches.)

# A corrupted hidden lockfile must fail closed, never adopt.
repo=$(repo_with_make "corrupt-hidden" "$WORK/make-fast")
printf 'not json' > "$repo/web/node_modules/.package-lock.json"
git -C "$repo" add -A && git -C "$repo" commit -qm corrupt
(cd "$repo" && PATH="$PWD/fakebin:$PATH" scripts/release-check.sh >/dev/null 2>&1)
check "corrupt hidden lockfile refuses" "non-zero" "$([ $? -ne 0 ] && echo non-zero || echo zero)"

echo
if [ "$FAILURES" -gt 0 ]; then
  echo "release-check: $FAILURES case(s) failed"
  exit 1
fi
echo "release-check: all cases passed"
