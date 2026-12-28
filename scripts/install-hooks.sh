#!/usr/bin/env bash
# Hook installer (BE-127): make hooks-install.
#
# Copies the push gate into this clone's real hooks directory. It must be
# a copy, not a core.hooksPath folder in the repo: that folder changes
# with the branch you are on, and on a branch older than the hook git
# would skip the gate silently. A copy works on every branch. The cost:
# run make hooks-install again whenever the hook changes.
#
# Copies three files into `git rev-parse --git-path hooks`:
#   pre-push.sh        -> pre-push
#   push-gate.sh       -> push-gate.sh
#   release-records.sh -> release-records.sh
# The hook finds the other two beside itself (see scripts/pre-push.sh).
#
# Refuses, and changes nothing: outside a repository, when
# core.hooksPath is set (git would ignore .git/hooks), and when a
# pre-push that isn't ours is already there. Installing twice is fine.

set -u

MARKER="# todo-agent push gate"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

command -v git >/dev/null 2>&1 || { echo "install-hooks: git is required" >&2; exit 1; }

# Inside a repository? This answers only here.
hooks_dir="$(git rev-parse --git-path hooks 2>/dev/null)" || {
  echo "install-hooks: refuse: not inside a git repository" >&2
  exit 1
}
hooks_dir="$(cd "$hooks_dir" && pwd)" || exit 1

# git ignores .git/hooks entirely while core.hooksPath is set.
if [ -n "$(git config --get core.hooksPath 2>/dev/null)" ]; then
  echo "install-hooks: refuse: core.hooksPath is set, so git would ignore $hooks_dir. Unset it first: git config --unset core.hooksPath" >&2
  exit 1
fi

[ -d "$hooks_dir" ] || mkdir -p "$hooks_dir" || { echo "install-hooks: can't create $hooks_dir" >&2; exit 1; }

# Never overwrite a hook we didn't write. Recognise ours by the marker.
if [ -f "$hooks_dir/pre-push" ] && ! grep -q "$MARKER" "$hooks_dir/pre-push"; then
  echo "install-hooks: refuse: $hooks_dir/pre-push exists and is not the todo-agent gate. Inspect it, then remove or rename it first." >&2
  exit 1
fi

for name in pre-push.sh push-gate.sh release-records.sh; do
  [ -f "$ROOT/scripts/$name" ] || { echo "install-hooks: refuse: missing $ROOT/scripts/$name" >&2; exit 1; }
done

cp "$ROOT/scripts/pre-push.sh" "$hooks_dir/pre-push" || exit 1
cp "$ROOT/scripts/push-gate.sh" "$hooks_dir/push-gate.sh" || exit 1
cp "$ROOT/scripts/release-records.sh" "$hooks_dir/release-records.sh" || exit 1

chmod +x "$hooks_dir/pre-push" "$hooks_dir/push-gate.sh" "$hooks_dir/release-records.sh" || exit 1

echo "install-hooks: $hooks_dir/pre-push installed (push-gate.sh and release-records.sh beside it)"
