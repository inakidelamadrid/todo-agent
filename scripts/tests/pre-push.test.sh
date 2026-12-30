#!/usr/bin/env bash
# Tests for scripts/pre-push.sh and scripts/install-hooks.sh (BE-127).
# Plain bash: one line per case, exit 1 if any case fails. Real git
# throughout: a temporary bare remote, real clones, real `git push` —
# the hook runs because the installer put it there. Records are written
# with release-records.sh add; the suites never run.
set -uo pipefail

SCRIPTS="$(cd "$(dirname "$0")/.." && pwd)"
FAILURES=0
STAMP="2026-12-28T18:04:11Z"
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

# run_push <clone> <refspec> [extra flags]: prints the hook's stderr,
# then the exit code on its own line.
run_push() {
  local dir=$1 refspec=$2
  shift 2
  git -C "$dir" push "$@" origin "$refspec" 2>&1
  echo "$?"
}

# new_clone <name>: a fresh clone of the empty bare remote, with the
# installer run inside it, echo'ing the path.
new_clone() {
  local c="$WORK/$1"
  git clone -q "$ORIGIN" "$c" 2>/dev/null
  git -C "$c" config user.email agent@test
  git -C "$c" config user.name agent
  (cd "$c" && "$SCRIPTS/install-hooks.sh" >/dev/null 2>&1)
  echo "$c"
}

# commit <clone> <marker>: one commit on the current (unborn or not)
# branch, echo'ing the new HEAD sha.
commit() {
  echo "$2" > "$1/c.txt"
  git -C "$1" add c.txt
  git -C "$1" commit -qm "c:$2"
  git -C "$1" rev-parse HEAD
}

release_on() { git -C "$1" config --local todo-agent.release true; }

tree_of() { git -C "$1" rev-parse HEAD^{tree}; }

add_record() { "$SCRIPTS/release-records.sh" add "$2" "$3" "$STAMP" 1 1 1 60 "$1/.deployreqs"; }

ORIGIN="$WORK/origin.git"
git init --bare -q "$ORIGIN"

# ── Case: a feature branch push succeeds without proof ────────────────
role=$(new_clone role-feature)
git -C "$role" checkout -q -b feature
sha=$(commit "$role" feature-1)
out=$(run_push "$role" feature)
rc=${out##*$'\n'}
check "feature branch push succeeds without proof" "0" "$rc"

# ── Case: a role clone can't push main ─────────────────────────────────
sha=$(commit "$role" role-1)
out=$(run_push "$role" HEAD:main)
rc=${out##*$'\n'}
check "role clone push to main refused" "1" "$rc"
case "$out" in *"only the main workspace"*) echo "ok   role clone refusal names the workspace";; *) echo "FAIL role clone refusal names the workspace: [$out]"; FAILURES=$((FAILURES + 1));; esac

# ── Case: my-branch:main is refused ────────────────────────────────────
git -C "$role" checkout -q -b my-branch
sha=$(commit "$role" my-branch-1)
out=$(run_push "$role" my-branch:main)
rc=${out##*$'\n'}
check "my-branch:main refused" "1" "$rc"
check "origin still has no main" "" "$(git -C "$ORIGIN" for-each-ref refs/heads/main --format='%(refname)')"

# ── Case: a release clone needs a record ───────────────────────────────
rel=$(new_clone rel-needs-record)
release_on "$rel"
sha=$(commit "$rel" no-record-yet)
out=$(run_push "$rel" HEAD:main)
rc=${out##*$'\n'}
check "release clone without record refused" "1" "$rc"
case "$out" in *"make release-check"*) echo "ok   refusal names make release-check";; *) echo "FAIL refusal names make release-check: [$out]"; FAILURES=$((FAILURES + 1));; esac

# ── Case: a release clone pushes main with a record ────────────────────
sha=$(commit "$rel" with-record)
add_record "$rel" "$(tree_of "$rel")" "$sha"
out=$(run_push "$rel" HEAD:main)
rc=${out##*$'\n'}
check "main push with record allowed" "0" "$rc"

# ── Case: a new commit needs a new record ──────────────────────────────
sha=$(commit "$rel" newer-unrecorded)
out=$(run_push "$rel" HEAD:main)
rc=${out##*$'\n'}
check "new main commit without new record refused" "1" "$rc"
add_record "$rel" "$(tree_of "$rel")" "$sha"
out=$(run_push "$rel" HEAD:main)
rc=${out##*$'\n'}
check "same commit allowed after adding its record" "0" "$rc"

# ── Case: production is refused, even with that record ─────────────────
out=$(run_push "$rel" HEAD:production)
rc=${out##*$'\n'}
check "production push refused even with record" "1" "$rc"
case "$out" in *"open a pull request"*) echo "ok   production refusal says what to do";; *) echo "FAIL production refusal says what to do: [$out]"; FAILURES=$((FAILURES + 1));; esac
check "origin still has no production" "" "$(git -C "$ORIGIN" for-each-ref refs/heads/production --format='%(refname)')"

# ── Case: a force-push is refused even with proof ──────────────────────
force=$(new_clone rel-force)
release_on "$force"
sha=$(commit "$force" force-base)
add_record "$force" "$(tree_of "$force")" "$sha"
out=$(run_push "$force" HEAD:main)
rc=${out##*$'\n'}
check "main established from main workspace" "0" "$rc"
echo rewarped > "$force/c.txt"
git -C "$force" add c.txt
git -C "$force" commit -q --amend -m "rewritten"
sha=$(git -C "$force" rev-parse HEAD)
add_record "$force" "$(tree_of "$force")" "$sha"
out=$(run_push "$force" HEAD:main --force)
rc=${out##*$'\n'}
check "force-push refused even with record" "1" "$rc"
case "$out" in *"force-push"*) echo "ok   force-push refusal names the push";; *) echo "FAIL force-push refusal names the push: [$out]"; FAILURES=$((FAILURES + 1));; esac

# ── Case: deleting main is refused ─────────────────────────────────────
out=$(run_push "$force" :main)
rc=${out##*$'\n'}
check "deleting main refused" "1" "$rc"
case "$out" in *"deleting"*) echo "ok   delete refusal names the delete";; *) echo "FAIL delete refusal names the delete: [$out]"; FAILURES=$((FAILURES + 1));; esac

# ── Case: a push is refused when jq isn't on the PATH ──────────────────
nojq=$(new_clone rel-nojq)
release_on "$nojq"
sha=$(commit "$nojq" needs-jq)
add_record "$nojq" "$(tree_of "$nojq")" "$sha"
# A PATH without jq: the push must spawn git and nothing else (the hook's
# only external tools), so a fakebin containing git alone will do — jq's
# absence is what makes the record lookup fail closed.
NOJQ="$WORK/fakebin"
mkdir -p "$NOJQ"
ln -s "$(command -v git)" "$NOJQ/git"
out=$(PATH="$NOJQ" git -C "$nojq" push origin HEAD:main 2>&1)
rc=$?
check "missing jq refuses" "1" "$rc"
out=$(git -C "$nojq" push origin HEAD:main 2>&1)
rc=$?
check "same push allowed with jq restored" "0" "$rc"

# ── Case: the hook still works on a branch without the scripts ─────────
clean=$(new_clone rel-clean-tree)
release_on "$clean"
sha=$(commit "$clean" tree-has-no-scripts)
out=$(git -C "$clean" ls-tree --name-only HEAD | grep -c "^scripts$" || true)
check "worktree really has no scripts" "0" "$out"
add_record "$clean" "$(tree_of "$clean")" "$sha"
out=$(run_push "$clean" HEAD:main)
rc=${out##*$'\n'}
check "hook works from a tree without scripts" "0" "$rc"

# ── Case: the installer keeps a foreign hook ───────────────────────────
foreign=$(new_clone has-foreign-hook)
printf '#!/bin/sh\nexit 0\n' > "$foreign/.git/hooks/pre-push"
chmod +x "$foreign/.git/hooks/pre-push"
before=$(cat "$foreign/.git/hooks/pre-push")
(cd "$foreign" && "$SCRIPTS/install-hooks.sh") >/dev/null 2>&1
rc=$?
check "installer refuses a foreign pre-push" "1" "$rc"
check "foreign hook untouched" "$before" "$(cat "$foreign/.git/hooks/pre-push")"

# ── Case: the installer refuses when core.hooksPath is set ─────────────
paths=$(new_clone has-hookspath)
git -C "$paths" config core.hooksPath .githooks
(cd "$paths" && "$SCRIPTS/install-hooks.sh") >/dev/null 2>&1
rc=$?
check "installer refuses core.hooksPath" "1" "$rc"

# ── Case: installing twice is fine, and the copies are executable ──────
plain=$(new_clone plain-twice)
(cd "$plain" && "$SCRIPTS/install-hooks.sh" >/dev/null) && first=0 || first=1
(cd "$plain" && "$SCRIPTS/install-hooks.sh" >/dev/null) && second=0 || second=1
check "first install exits 0" "0" "$first"
check "second install exits 0" "0" "$second"
check "installed hook is executable" "yes" "$([ -x "$plain/.git/hooks/pre-push" ] && echo yes || echo no)"
check "installed hook carries our marker" "yes" "$(grep -q 'todo-agent push gate' "$plain/.git/hooks/pre-push" && echo yes || echo no)"

echo
if [ "$FAILURES" -gt 0 ]; then
  echo "pre-push: $FAILURES case(s) failed"
  exit 1
fi
echo "pre-push: all cases passed"
