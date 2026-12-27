#!/usr/bin/env bash
# Push gate rules (BE-126): who may push to which branch.
#
# Infra, not app: lives in scripts/ and needs only bash 3.2, exactly what
# macOS ships. Pure predicates — they decide from their arguments alone;
# they run no git, read no files (not even .deployreqs) and print nothing
# when the push is allowed. BE-127's pre-push hook gathers the facts from
# git and the workspace and calls push_refusal for each line of its input.
#
# The rules, in the order push_refusal checks them:
#
#   1. The remote ref isn't protected          allowed
#   2. A hash isn't 40 hex characters          refused: can't read this push
#   3. Deletes a protected branch              refused, everywhere
#   4. Not the main workspace                  refused
#   5. Not a fast-forward, not a new branch    refused: force-push
#   6. Not tested                              refused: run make release-check
#   7. Otherwise                               allowed
#
# Facts <can_release> <is_fast_forward> <is_tested> are the words "yes"
# or "no". Anything other than "yes" counts as "no", so an empty or
# missing fact refuses: fail closed, like every check in scripts/.
#
# The remote ref decides, not the local one, so `my-branch:main` is a
# push to main. The only protected refs are refs/heads/main and
# refs/heads/production; refs/heads/main2 and refs/tags/main are not.

ZERO_HASH=0000000000000000000000000000000000000000
_HEX40_RE='^[0-9a-f]{40}$'

# is_protected_ref <remote_ref> — true for exactly the refs a push may
# never be forced onto or delete: the branches Render deploys from.
is_protected_ref() {
  case "$1" in
    refs/heads/main | refs/heads/production) return 0 ;;
    *) return 1 ;;
  esac
}

# is_hash <text> — true for exactly 40 lowercase hex characters: the
# shape of every object name git can put on a hook's input line. 40
# zeros is a valid hash meaning "does not exist".
is_hash() {
  [[ "$1" =~ $_HEX40_RE ]]
}

# push_refusal <remote_ref> <local_hash> <remote_hash> \
#              <can_release> <is_fast_forward> <is_tested>
#
# Decides one line of a pre-push hook's input,
#   <local_ref> <local_hash> <remote_ref> <remote_hash>.
# Returns 0 (allowed, silent) or 1 (refused, prints the reason and what
# to do next on stderr).
push_refusal() {
  local remote_ref=$1 local_hash=$2 remote_hash=$3
  local can_release=$4 is_fast_forward=$5 is_tested=$6
  local branch=${remote_ref#refs/heads/}

  is_protected_ref "$remote_ref" || return 0

  if ! is_hash "$local_hash" || ! is_hash "$remote_hash"; then
    echo "push-gate: can't read this push to '$remote_ref': a hash isn't 40 hex characters. Push again; if it persists, run git fsck." >&2
    return 1
  fi

  if [ "$local_hash" = "$ZERO_HASH" ]; then
    echo "push-gate: deleting '$branch' is refused, everywhere. To restore it: git push origin <commit>:$branch" >&2
    return 1
  fi

  if [ "$can_release" != yes ]; then
    echo "push-gate: only the main workspace may push to main or production (this clone has no todo-agent.release=true). Push to another branch instead." >&2
    return 1
  fi

  if [ "$is_fast_forward" != yes ] && [ "$remote_hash" != "$ZERO_HASH" ]; then
    echo "push-gate: force-push to '$branch' refused. Pull or rebase onto it first, then push again." >&2
    return 1
  fi

  if [ "$is_tested" != yes ]; then
    echo "push-gate: '$branch' has no passing test record. Run \`make release-check\`, then push again." >&2
    return 1
  fi

  return 0
}
