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
  touch "$repo/web/node_modules/.package-lock.json"
  printf 'lock\n' > "$repo/web/package-lock.json"
  printf 'lock\n' > "$repo/web/node_modules/.package-lock.json"
  git -C "$repo" init -q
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
check "piped fast run finishes well under 30 s" "yes" "$([ "$elapsed" -lt 10 ] && echo yes || echo no)"

# BUG-004 row 5: branch switches must not trip the package check when the
# lockfile contents didn't change.
repo=$(repo_with_make "branch-switch" "$WORK/make-fast")
# Simulate: the lockfile's mtime moves forward, contents identical.
touch "$repo/web/package-lock.json"
(cd "$repo" && PATH="$PWD/fakebin:$PATH" scripts/release-check.sh >/dev/null 2>&1)
check "same lockfile contents still pass" "present" "$([ -f "$repo/.deployreqs" ] && echo present || echo absent)"
# A real content change must still refuse.
printf 'changed\n' > "$repo/web/package-lock.json"
touch "$repo/web/node_modules/.package-lock.json"  # newer than the lockfile
(cd "$repo" && PATH="$PWD/fakebin:$PATH" scripts/release-check.sh >/dev/null 2>&1)
check "changed lockfile refuses" "non-zero" "$([ $? -ne 0 ] && echo non-zero || echo zero)"

echo
if [ "$FAILURES" -gt 0 ]; then
  echo "release-check: $FAILURES case(s) failed"
  exit 1
fi
echo "release-check: all cases passed"
