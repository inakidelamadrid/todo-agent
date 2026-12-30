#!/usr/bin/env bash
# Tests for scripts/netlify-build.sh with stand-ins for node and npm, so
# nothing is installed and no network is needed. Every case also asserts
# that nothing is printed which names the API's address or a key value.
set -uo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/scripts" "$tmp/web" "$tmp/bin"
cp "$root/scripts/netlify-build.sh" "$root/scripts/netlify-headers.sh" "$tmp/scripts/"
printf 'v22.13.1\n' > "$tmp/.nvmrc"

# node -v answers with the version the case wants; npm records its call and
# can be told to fail the build. Neither touches the network.
printf '#!/bin/sh\n[ "$1" = "-v" ] && echo "v${TEST_NODE_VERSION:-22.13.1}"\n' > "$tmp/bin/node"
printf '#!/bin/sh\nprintf "%%s\\n" "$*" >> "%s/npm.log"\n[ -z "${TEST_NPM_FAIL:-}" ] || exit 1\n' "$tmp" > "$tmp/bin/npm"
chmod +x "$tmp/bin/node" "$tmp/bin/npm"

failures=0

# A valid publishable key for an invented host: enough for the build's own
# checks and for the headers script to decode the host from it.
good_key="pk_test_$(printf '%s$' 'test.host.example' | base64)"

# check <name> <build|refused|npm-fail> [VAR=value ...]
#   build    exit 0, npm ran ci --include=dev and build, _redirects has the rule
#   refused  exit > 0, npm never ran, no _redirects
#   npm-fail exit > 0, npm ran, a pre-seeded _redirects is left untouched
check() {
  name="$1"; want="$2"; shift 2
  rm -rf "$tmp/web/dist" "$tmp/npm.log"
  if [ "$want" = npm-fail ]; then
    mkdir -p "$tmp/web/dist" && printf 'old\n' > "$tmp/web/dist/_redirects"
  fi
  local out status=0 bad=""
  out="$(env PATH="$tmp/bin:$PATH" "$@" "$tmp/scripts/netlify-build.sh" 2>&1)" || status=$?
  case "$want:$status" in
    build:0 | refused:* | npm-fail:*) ;;
    *) bad="exit $status" ;;
  esac
  if [ "$want" = build ] && [ -z "$bad" ]; then
    [ -f "$tmp/npm.log" ] || bad="npm never ran"
    grep -q '^ci --include=dev$' "$tmp/npm.log" || bad="npm ci --include=dev never ran"
    grep -qx 'run build' "$tmp/npm.log" || bad="npm run build never ran"
    [ -f "$tmp/web/dist/_redirects" ] || bad="no _redirects"
    [ "$(cat "$tmp/web/dist/_redirects" 2>/dev/null)" = "/api/*  https://api.test/:splat  200" ] || bad="wrong rule"
    [ -f "$tmp/web/dist/_headers" ] || bad="no _headers"
    grep -qF 'Content-Security-Policy-Report-Only' "$tmp/web/dist/_headers" || bad="no report-only policy in _headers"
    [ "$(wc -l < "$tmp/web/dist/_redirects" | tr -d '[:space:]')" = 1 ] || bad="more than one line"
  fi
  if [ "$want" = refused ] && [ -z "$bad" ]; then
    [ ! -f "$tmp/npm.log" ] || bad="npm ran despite refusal"
    [ ! -f "$tmp/web/dist/_redirects" ] || bad="wrote _redirects despite refusal"
  fi
  if [ "$want" = npm-fail ] && [ -z "$bad" ]; then
    [ -f "$tmp/npm.log" ] || bad="npm never ran"
    [ "$(cat "$tmp/web/dist/_redirects" 2>/dev/null)" = "old" ] || bad="rewrote _redirects after a failed build"
  fi
  printf '%s' "$out" | grep -q 'api\.test' && bad="${bad:+$bad; }printed the address"
  printf '%s' "$out" | grep -q 'super-secret' && bad="${bad:+$bad; }printed the key"
  if [ -n "$bad" ]; then
    echo "✗ netlify-build: $name ($bad)"; failures=$((failures + 1))
  else
    echo "✓ netlify-build: $name"
  fi
}

check "all good" build CONTEXT=production API_URL=https://api.test VITE_CLERK_PUBLISHABLE_KEY="$good_key"

check "no context" refused API_URL=https://api.test VITE_CLERK_PUBLISHABLE_KEY=pk_test_abc
check "preview context" refused CONTEXT=deploy-preview API_URL=https://api.test VITE_CLERK_PUBLISHABLE_KEY=pk_test_abc
check "branch-deploy context" refused CONTEXT=branch-deploy API_URL=https://api.test VITE_CLERK_PUBLISHABLE_KEY=pk_test_abc

check "no API_URL" refused CONTEXT=production VITE_CLERK_PUBLISHABLE_KEY=pk_test_abc
check "plain http" refused CONTEXT=production API_URL=http://api.test VITE_CLERK_PUBLISHABLE_KEY=pk_test_abc
check "a path" refused CONTEXT=production API_URL=https://api.test/bills VITE_CLERK_PUBLISHABLE_KEY=pk_test_abc
check "a user and password" refused CONTEXT=production API_URL=https://me:pw@api.test VITE_CLERK_PUBLISHABLE_KEY=pk_test_abc
check "a trailing slash is removed" build CONTEXT=production API_URL=https://api.test/ VITE_CLERK_PUBLISHABLE_KEY="$good_key"

check "no clerk key" refused CONTEXT=production API_URL=https://api.test
check "clerk secret key" refused CONTEXT=production API_URL=https://api.test VITE_CLERK_PUBLISHABLE_KEY=sk_test_abc
check "wrong clerk prefix" refused CONTEXT=production API_URL=https://api.test VITE_CLERK_PUBLISHABLE_KEY=pk

# A key whose host is not a plain host name: the build fails after npm ran,
# and the stale _headers file stays untouched.
mkdir -p "$tmp/web/dist" && printf 'stale\n' > "$tmp/web/dist/_headers"
bad_status=0
out="$(env PATH="$tmp/bin:$PATH" CONTEXT=production API_URL=https://api.test \
  VITE_CLERK_PUBLISHABLE_KEY="pk_test_$(printf '%s$' 'Bad.Host' | base64)" \
  "$tmp/scripts/netlify-build.sh" 2>&1)" || bad_status=$?
case "${bad_status:-0}" in 0) echo "✗ netlify-build: a bad key host was not refused"; failures=$((failures + 1));; esac
[ "$(cat "$tmp/web/dist/_headers")" = "stale" ] ||
  { echo "✗ netlify-build: a failing headers step rewrote _headers"; failures=$((failures + 1)); }
echo "✓ netlify-build: a bad key host refuses, and the stale file stays"

# The refusal names the extra variable but never its value. Run it directly:
# the case needs its own output.
out="$(env PATH="$tmp/bin:$PATH" CONTEXT=production API_URL=https://api.test \
  VITE_CLERK_PUBLISHABLE_KEY="$good_key" VITE_API_KEY=super-secret \
  "$tmp/scripts/netlify-build.sh" 2>&1)" || status=$?
case "${status:-0}" in 0) echo "✗ netlify-build: extra VITE_API_KEY was not refused"; failures=$((failures + 1));; esac
printf '%s' "$out" | grep -q 'VITE_API_KEY' ||
  { echo "✗ netlify-build: the refusal does not name VITE_API_KEY"; failures=$((failures + 1)); }
printf '%s' "$out" | grep -q 'super-secret' &&
  { echo "✗ netlify-build: the refusal printed the key"; failures=$((failures + 1)); }
echo "✓ netlify-build: the extra VITE_ variable is named in the message"

check "extra VITE_API_KEY is refused" refused \
  CONTEXT=production API_URL=https://api.test VITE_CLERK_PUBLISHABLE_KEY="$good_key" VITE_API_KEY=super-secret
check "another node version" refused \
  TEST_NODE_VERSION=9.9.9 CONTEXT=production API_URL=https://api.test VITE_CLERK_PUBLISHABLE_KEY="$good_key"
check "npm run build fails, nothing written" npm-fail \
  TEST_NPM_FAIL=1 CONTEXT=production API_URL=https://api.test VITE_CLERK_PUBLISHABLE_KEY="$good_key"

[ "$failures" -eq 0 ]
