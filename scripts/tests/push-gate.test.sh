#!/usr/bin/env bash
# Tests for scripts/push-gate.sh (BE-126). Plain bash: one line per case,
# exit 1 if any case fails. No test framework, no git: the gate is pure,
# so every case is a call with facts as arguments.
set -uo pipefail

SCRIPT="$(cd "$(dirname "$0")/.." && pwd)/push-gate.sh"
FAILURES=0

# Loading the gate must print and run nothing.
LOAD_OUT=$(. "$SCRIPT" 2>&1)

check() {
  local name=$1 expected=$2 actual=$3
  if [ "$expected" = "$actual" ]; then
    echo "ok   $name"
  else
    echo "FAIL $name: expected [$expected], got [$actual]"
    FAILURES=$((FAILURES + 1))
  fi
}

# allowed <name> <remote_ref> <local> <remote> <release> <ff> <tested>:
# an allowed push is exit 0 and silent.
allowed() {
  local name=$1 remote_ref=$2 local=$3 remote=$4 release=$5 ff=$6 tested=$7
  out=$(. "$SCRIPT"; push_refusal "$remote_ref" "$local" "$remote" "$release" "$ff" "$tested" 2>&1)
  rc=$?
  check "$name (exit 0)" "0" "$rc"
  check "$name (silent)" "" "$out"
}

# refused <name> <needle> <remote_ref> <local> <remote> <release> <ff> <tested>:
# a refused push is exit 1 and the message contains <needle>.
refused() {
  local name=$1 needle=$2 remote_ref=$3 local=$4 remote=$5 release=$6 ff=$7 tested=$8
  out=$(. "$SCRIPT"; push_refusal "$remote_ref" "$local" "$remote" "$release" "$ff" "$tested" 2>&1)
  rc=$?
  check "$name (exit 1)" "1" "$rc"
  case "$out" in
    *"$needle"*) echo "ok   $name (message)";;
    *) echo "FAIL $name (message): [$out] does not name [$needle]"; FAILURES=$((FAILURES + 1));;
  esac
}

HEX_A=$(printf 'a%.0s' $(seq 40))
HEX_B=$(printf 'b%.0s' $(seq 40))
HEX64_A=$(printf 'a%.0s' $(seq 64))
ZEROS=$(printf '0%.0s' $(seq 40))
ZEROS64=$(printf '0%.0s' $(seq 64))

check "loading push-gate.sh prints nothing" "" "$LOAD_OUT"

# is_zero_hash: every character a zero, any length — "does not exist".
. "$SCRIPT"
check "is_zero_hash accepts 40 zeros" "0" "$(is_zero_hash "$ZEROS"; echo $?)"
check "is_zero_hash accepts 64 zeros" "0" "$(is_zero_hash "$ZEROS64"; echo $?)"
check "is_zero_hash rejects a hash with a letter" "1" "$(is_zero_hash "${ZEROS}a"; echo $?)"
check "is_zero_hash rejects a real hash" "1" "$(is_zero_hash "$HEX_A"; echo $?)"
check "is_zero_hash rejects empty" "1" "$(is_zero_hash ""; echo $?)"

# is_protected_ref: exactly main and production.
check "refs/heads/main is protected" "0" "$(is_protected_ref refs/heads/main; echo $?)"
check "refs/heads/production is protected" "0" "$(is_protected_ref refs/heads/production; echo $?)"
check "refs/heads/main2 is not protected" "1" "$(is_protected_ref refs/heads/main2; echo $?)"
check "refs/tags/main is not protected" "1" "$(is_protected_ref refs/tags/main; echo $?)"
check "refs/heads/mainx is not protected" "1" "$(is_protected_ref refs/heads/mainx; echo $?)"

# Table row 1: the remote ref isn't protected — allowed in every
# workspace, with or without any fact.
allowed "row 1: feature branch in a role workspace" \
  refs/heads/feature "$HEX_A" "$HEX_B" no yes yes
allowed "row 1: feature branch, untested" \
  refs/heads/feature "$HEX_A" "$HEX_B" yes yes no

# Hash shapes: git sends real hashes (40 hex on SHA-1, 64 on SHA-256);
# no length check refuses them.
allowed "hashes: 64-hex push accepted (SHA-256 clone)" \
  refs/heads/main "$HEX64_A" "$HEX_B" yes yes yes

# Table row 2: production changes only through a pull request, so every
# push is refused with the same advice, whatever the facts say.
refused "row 2: production, main workspace, with a record" "open a pull request" \
  refs/heads/production "$HEX_A" "$HEX_B" yes yes yes
refused "row 2: production without a record" "open a pull request" \
  refs/heads/production "$HEX_A" "$HEX_B" yes yes no
refused "row 2: production as a new branch" "open a pull request" \
  refs/heads/production "$HEX_A" "$ZEROS" yes no yes
refused "row 2: production from a role workspace" "open a pull request" \
  refs/heads/production "$HEX_A" "$HEX_B" no yes yes
refused "row 2: force-push to production" "open a pull request" \
  refs/heads/production "$HEX_A" "$HEX_B" yes no yes
refused "row 2: deleting production with 64-hex zeros" "open a pull request" \
  refs/heads/production "$ZEROS64" "$HEX64_A" yes yes yes

# Table row 3: deleting main is refused, even in the main workspace
# (local hash of all zeros, remote exists).
refused "row 3: deleting main in the main workspace" "deleting" \
  refs/heads/main "$ZEROS" "$HEX_B" yes yes yes
refused "row 3: deleting main with 64-hex zeros" "deleting" \
  refs/heads/main "$ZEROS64" "$HEX64_A" yes yes yes

# Table row 4: a role workspace can never push main.
refused "row 4: role workspace pushes main" "only the main workspace" \
  refs/heads/main "$HEX_A" "$HEX_B" no yes yes

# Table row 5: not a fast-forward and not a new branch is a force-push,
# refused even with full proof.
refused "row 5: force-push with proof" "force-push" \
  refs/heads/main "$HEX_A" "$HEX_B" yes no yes

# Table row 5, exception: the remote hash of all zeros is a new branch,
# so the first push is allowed with proof, even though git can't call it
# a fast-forward.
allowed "row 5: main new branch with record allowed" \
  refs/heads/main "$HEX_A" "$ZEROS" yes no yes

# Table row 6: main needs a test record.
refused "row 6: untested push to main" "make release-check" \
  refs/heads/main "$HEX_A" "$HEX_B" yes yes no

# An empty fact counts as "no": each of the three, in the row where it
# would otherwise allow the push.
refused "empty can_release" "only the main workspace" \
  refs/heads/main "$HEX_A" "$HEX_B" "" yes yes
refused "empty is_fast_forward" "force-push" \
  refs/heads/main "$HEX_A" "$HEX_B" yes "" yes
refused "empty is_tested on main" "make release-check" \
  refs/heads/main "$HEX_A" "$HEX_B" yes yes ""

echo
if [ "$FAILURES" -gt 0 ]; then
  echo "push-gate: $FAILURES case(s) failed"
  exit 1
fi
echo "push-gate: all cases passed"
