#!/usr/bin/env bash
# Tests for scripts/netlify-ignore.sh in a tiny git repository. Netlify reads
# the exit code backwards: 0 skips the build, 1 builds.
set -uo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

repo="$tmp/repo"
git init -q "$repo"
cd "$repo" || exit 1
git config user.email test@test.test
git config user.name test
git config commit.gpgsign false

# The fixture starts with every watched path present, so the pathspec in the
# script always resolves. A commit then changes exactly one kind of file, and
# its hash is kept in a named variable the cases address.
mkdir -p web/src scripts api
printf 'v22.13.1\n' > .nvmrc
printf 'title = "netlify"\n' > netlify.toml
printf 'x\n' > web/src/index.ts
printf '#!/usr/bin/env bash\nexit 1\n' > scripts/netlify-build.sh
printf '#!/usr/bin/env bash\nexit 1\n' > scripts/netlify-ignore.sh
printf 'route\n' > api/router.py
git add -A
git commit -q -m base
base="$(git rev-parse HEAD)"

bump() { printf '%s\n' "$(cat "$1")next" > "$1"; }
bump api/router.py;            commit() { git add -A; git commit -q -m "$1"; }; commit api-only
api_only="$(git rev-parse HEAD)"
bump web/src/index.ts;         commit web-only
web="$(git rev-parse HEAD)"
bump .nvmrc;                   commit .nvmrc
nvmrc="$(git rev-parse HEAD)"
bump netlify.toml;             commit netlify.toml
toml="$(git rev-parse HEAD)"
bump scripts/netlify-build.sh; commit netlify-script
script="$(git rev-parse HEAD)"
bump web/src/index.ts; bump api/router.py; commit web-and-api
mid="$(git rev-parse HEAD)"
bump api/router.py;            commit api-again
end="$(git rev-parse HEAD)"

# The real script replaces its stand-in; rm first, so the copy keeps its
# executable bit instead of the stand-in's mode.
rm -f scripts/netlify-ignore.sh
cp "$root/scripts/netlify-ignore.sh" scripts/netlify-ignore.sh

failures=0

# check <name> <skip|build> <cached-ref> <commit-ref> [PATH=...]
check() {
  name="$1"; want="$2"; cached="$3"; ref="$4"; shift 4
  local out status=0 bad=""
  out="$(env PATH="$tmp/bin:$PATH" "$@" CACHED_COMMIT_REF="$cached" COMMIT_REF="$ref" \
    "$repo/scripts/netlify-ignore.sh" 2>&1)" || status=$?
  [ "$status" = 0 ] || [ "$status" = 1 ] || bad="exit $status is neither 0 nor 1"
  [ "$status" = "$([ "$want" = skip ] && echo 0 || echo 1)" ] || bad="${bad:+$bad; }wanted $want, exit $status"
  printf '%s' "$out" | grep -q "$want" || bad="${bad:+$bad; }no '$want' in the message"
  [ "$(printf '%s\n' "$out" | wc -l | tr -d '[:space:]')" = 1 ] || bad="more than one line"
  if [ -n "$bad" ]; then
    echo "✗ netlify-ignore: $name ($bad)"; failures=$((failures + 1))
  else
    echo "✓ netlify-ignore: $name"
  fi
}

check "only api/ changed" skip "$base" "$api_only"
check "web/ changed" build "$api_only" "$web"
check ".nvmrc changed" build "$api_only" "$nvmrc"
check "netlify.toml changed" build "$api_only" "$toml"
check "a netlify script changed" build "$api_only" "$script"
check "web changed earlier, last commit only api" build "$base" "$end"

check "both variables equal" build "$base" "$base"
check "a variable missing" build "unset" "$base"
env -u CACHED_COMMIT_REF COMMIT_REF="$base" "$repo/scripts/netlify-ignore.sh" >/dev/null 2>&1 &&
  { echo "✗ netlify-ignore: missing CACHED_COMMIT_REF was not noticed"; failures=$((failures + 1)); } ||
  echo "✓ netlify-ignore: a variable missing (checked directly)"

check "a commit git cannot resolve" build "e69de29bb2d1d6434b82929be7be5c4a5e4a5e4a" "$base"

# git broken → build, and the exit code is still 1.
mkdir -p "$tmp/fakebin"
printf '#!/bin/sh\nexit 3\n' > "$tmp/fakebin/git"
chmod +x "$tmp/fakebin/git"
check "git fails" build "$base" "$api_only" "PATH=$tmp/fakebin:$PATH"

[ "$failures" -eq 0 ]
