#!/usr/bin/env bash
# todo-agent push gate (BE-127): the pre-push hook, installed by
# scripts/install-hooks.sh (make hooks-install).
#
# todo-agent push gate
#
# ^ that line is the marker the installer greps for: it refuses to
# overwrite a pre-push that isn't ours.
#
# Git calls this hook with one line per branch on stdin:
#   <local_ref> <local_hash> <remote_ref> <remote_hash>
# A hash of all zeros (40 on a SHA-1 clone, 64 on SHA-256) means
# "does not exist": as the local hash it is a deletion, as the remote
# hash it is a new branch.
#
# This hook is a thin shell over the pure rules in push-gate.sh: it only
# gathers facts from git — the workspace setting (todo-agent.release),
# the pushed commit's tree hash, whether the push is a fast-forward, and
# the proof record in .deployreqs (via release-records.sh, needed for
# pushes to main only) — and lets push_refusal decide. It never runs the
# test suites.
#
# Fails closed: every fact starts as "no" and becomes yes only after its
# command succeeds, so any git error refuses a protected push. Only
# protected branches are gated; every other push passes through
# untouched, in every workspace.
#
# It lives here as a copy in every clone (make hooks-install), because
# git never installs hooks itself. Re-run make hooks-install after
# changing this file. Never push with --no-verify: see CLAUDE.md.

set -u

# Where the hook (and the two scripts the installer copies beside it) is.
HOOK_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)" || exit 1
GATE_LOADED=no

# Pushes to a protected ref. The hook only ever gates these; everything
# else is skipped without running a single git command.
while IFS= read -r line; do
  [ -z "$line" ] && continue
  set -- $line
  if [ "$#" -ne 4 ]; then
    echo "pre-push: can't read the hook line '$line': expected 4 words, got $#." >&2
    exit 1
  fi
  local_ref=$1 local_hash=$2 remote_ref=$3 remote_hash=$4

  case "$remote_ref" in
    refs/heads/main | refs/heads/production) ;;
    *) continue ;;
  esac

  # The pure rules live beside the hook. A missing copy refuses a
  # protected push; re-run make hooks-install.
  if [ "$GATE_LOADED" = no ]; then
    if [ ! -f "$HOOK_DIR/push-gate.sh" ] || ! . "$HOOK_DIR/push-gate.sh"; then
      echo "pre-push: can't load the rules: $HOOK_DIR/push-gate.sh is missing or broken. Re-run make hooks-install." >&2
      exit 1
    fi
    GATE_LOADED=yes
  fi

  # Fact 1 — the workspace may release only from the main clone.
  # --local: a global setting can never turn this on. An unset or
  # unparseable value prints nothing: no.
  can_release=no
  if [ "$(git config --local --type=bool --get todo-agent.release 2>/dev/null)" = true ]; then
    can_release=yes
  fi

  # Fact 2 — the tree of the pushed commit, the key the proof store is
  # read by. Fails on 40 zeros (a deletion) and on any git error.
  tree=""
  tree="$(git rev-parse --verify --quiet "${local_hash}^{tree}" 2>/dev/null)" || tree=""

  # Fact 3 — a fast-forward only when the remote commit is an ancestor
  # of the local one. An unknown remote commit isn't; push_refusal
  # still allows a new branch (40 zeros on the remote side).
  ff=no
  git merge-base --is-ancestor "$remote_hash" "$local_hash" >/dev/null 2>&1 && ff=yes

  # Fact 4 — the tree has a proof record. get exits 0 even when it finds
  # nothing, so require output too. A missing store, a missing jq or any
  # read failure leaves it no. push_refusal only weighs this fact for
  # pushes to main.
  tested=no
  if [ -n "$tree" ]; then
    toplevel="$(git rev-parse --show-toplevel 2>/dev/null)" || toplevel=""
    if [ -n "$toplevel" ]; then
      # Always pass the store's path: the installed copy would otherwise
      # look for .deployreqs inside .git/, where there is none.
      record="$("$HOOK_DIR/release-records.sh" get "$tree" "$toplevel/.deployreqs" 2>/dev/null)"
      [ -n "$record" ] && tested=yes
    fi
  fi

  if ! push_refusal "$remote_ref" "$local_hash" "$remote_hash" "$can_release" "$ff" "$tested"; then
    # The refusal message is already on stderr, from push-gate.sh.
    exit 1
  fi
done

exit 0
