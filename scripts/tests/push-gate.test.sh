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

# refused <name> <needle> ...: a refused push is exit 1 and the message
# contains <needle>.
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
ZEROS=$(printf '0%.0s' $(seq 40))

check "loading push-gate.sh prints nothing" "" "$LOAD_OUT"

# is_hash: 40 lowercase hex in, anything else out.
. "$SCRIPT"
check "is_hash accepts 40 hex" "0" "$(is_hash "$HEX_A"; echo $?)"
check "is_hash accepts 40 zeros" "0" "$(is_hash "$ZEROS"; echo $?)"
check "is_hash rejects 39 hex" "1" "$(is_hash "${HEX_A#a}"; echo $?)"
check "is_hash rejects uppercase" "1" "$(is_hash "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"; echo $?)"
check "is_hash rejects non-hex" "1" "$(is_hash "zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz"; echo $?)"
check "is_hash rejects empty" "1" "$(is_hash ""; echo $?)"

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

# Table row 2: a hash that isn't 40 hex can't be judged.
refused "row 2: malformed hash" "can't read this push" \
  refs/heads/main short "$HEX_B" yes yes yes

# Table row 3: deleting a protected branch is refused, even in the main
# workspace (local hash of 40 zeros, remote exists).
refused "row 3: deleting main in the main workspace" "deleting" \
  refs/heads/main "$ZEROS" "$HEX_B" yes yes yes

# Table row 4: a role workspace can never push main or production.
refused "row 4: role workspace pushes main" "only the main workspace" \
  refs/heads/main "$HEX_A" "$HEX_B" no yes yes
refused "row 4: role workspace pushes production" "only the main workspace" \
  refs/heads/production "$HEX_A" "$HEX_B" no yes yes

# Table row 5: not a fast-forward and not a new branch is a force-push,
# refused even with full proof.
refused "row 5: force-push with proof" "force-push" \
  refs/heads/main "$HEX_A" "$HEX_B" yes no yes

# Table row 5, exception: the remote hash of 40 zeros is a new branch, so
# the first push of production is allowed with proof, even though git
# can't call it a fast-forward.
allowed "row 5: first push of production with proof (new branch)" \
  refs/heads/production "$HEX_A" "$ZEROS" yes no yes

# Table row 6: an untested push to a protected branch is refused, and the
# message names the command that produces the proof.
refused "row 6: untested push" "make release-check" \
  refs/heads/main "$HEX_A" "$HEX_B" yes yes no

# An empty fact counts as "no": each of the three, in the row where it
# would otherwise allow the push.
refused "empty can_release" "only the main workspace" \
  refs/heads/main "$HEX_A" "$HEX_B" "" yes yes
refused "empty is_fast_forward" "force-push" \
  refs/heads/main "$HEX_A" "$HEX_B" yes "" yes
refused "empty is_tested" "make release-check" \
  refs/heads/main "$HEX_A" "$HEX_B" yes yes ""

echo
if [ "$FAILURES" -gt 0 ]; then
  echo "push-gate: $FAILURES case(s) failed"
  exit 1
fi
echo "push-gate: all cases passed"
