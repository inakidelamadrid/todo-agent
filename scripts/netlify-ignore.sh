#!/usr/bin/env bash
# Netlify's build-skip rule (BE-164). Netlify runs this and reads the exit
# code BACKWARDS: 0 SKIPS the build, and 1 (or anything else) builds.
#
# The only exit 0 is "certainly nothing in the web app changed", because a
# wrongly skipped build serves a stale site. Every missing variable, unknown
# commit, git failure or other doubt exits 1 and builds: a needless build
# only costs credits, a wrong skip serves the wrong code.
#
# The trap (ignore-builds docs): without a build cache, as on the first
# deploy, CACHED_COMMIT_REF equals the current commit, a plain git diff
# finds no change and would skip the FIRST deploy. Both variables must
# exist and differ before any diff means anything.

set -uo pipefail # not -e: a git failure is information, never a crash

cd "$(dirname "$0")/.." || exit 1

build() { echo "netlify-ignore: build ($1)"; exit 1; }
skip() { echo "netlify-ignore: skip ($1)"; exit 0; }

command -v git >/dev/null 2>&1 || build "git is required but missing"

[ -n "${CACHED_COMMIT_REF:-}" ] && [ -n "${COMMIT_REF:-}" ] ||
  build "CACHED_COMMIT_REF or COMMIT_REF is not set"

[ "$CACHED_COMMIT_REF" != "$COMMIT_REF" ] ||
  build "no earlier commit exists (no build cache), so a diff would say nothing"

git cat-file -e "$CACHED_COMMIT_REF^{commit}" 2>/dev/null ||
  build "the cached commit is not in this clone"
git cat-file -e "$COMMIT_REF^{commit}" 2>/dev/null ||
  build "the current commit is not in this clone"

# A change anywhere in the web app — its sources, the node version, the site
# description or the netlify scripts — means the site may have changed.
rc=0
git diff --quiet "$CACHED_COMMIT_REF" "$COMMIT_REF" -- \
  web/ .nvmrc netlify.toml scripts/netlify-*.sh || rc=$?
case $rc in
  0) skip "web/, .nvmrc, netlify.toml and the netlify scripts are unchanged" ;;
  1) build "something in the web app may have changed" ;;
  *) build "git failed with code $rc" ;;
esac
