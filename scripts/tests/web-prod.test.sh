#!/usr/bin/env bash
# Tests for scripts/web-prod.sh, with a stand-in for npm and made-up addresses.
set -uo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/scripts" "$tmp/web" "$tmp/bin"
cp "$root/scripts/web-prod.sh" "$tmp/scripts/"
printf '#!/bin/sh\necho "$API_URL" > "%s/started"\n' "$tmp" > "$tmp/bin/npm"
chmod +x "$tmp/bin/npm"
failures=0

# check <name> <address npm must get, or "refused"> <.env.local> <.env>
check() {
  rm -f "$tmp/started" "$tmp/web/.env.local" "$tmp/web/.env"
  [ -z "$3" ] || printf '%s\n' "$3" > "$tmp/web/.env.local"
  [ -z "$4" ] || printf '%s\n' "$4" > "$tmp/web/.env"
  local out status=0 got=refused
  out="$(API_URL=http://shell.test PATH="$tmp/bin:$PATH" "$tmp/scripts/web-prod.sh" 2>&1)" || status=$?
  [ ! -f "$tmp/started" ] || got="$(cat "$tmp/started")"
  if [ "$got" != "$2" ] || { [ "$2" = refused ] && [ "$status" -eq 0 ]; }; then
    echo "✗ web-prod: $1 (got: $got, exit $status)"; failures=$((failures + 1))
  elif printf '%s' "$out" | grep -q 'api\.test'; then
    echo "✗ web-prod: $1 (printed the address)"; failures=$((failures + 1))
  else
    echo "✓ web-prod: $1"
  fi
}

check "no files" refused "" ""
check "API_URL alone is not enough" refused "API_URL=https://api.test" ""
check "empty value" refused "PROD_API_URL=" ""
check "commented out" refused "# PROD_API_URL=https://api.test" ""
check "plain http" refused "PROD_API_URL=http://api.test" ""
check "a path" refused "PROD_API_URL=https://api.test/bills" ""
check "a user and password" refused "PROD_API_URL=https://me:pw@api.test" ""
check "reads .env.local" https://api.test "PROD_API_URL=https://api.test" ""
check "falls back to .env" https://api.test "API_URL=http://local.test" "PROD_API_URL=https://api.test"
check ".env.local wins" https://one.api.test "PROD_API_URL=https://one.api.test" "PROD_API_URL=https://two.api.test"
check "quotes and a trailing slash" https://api.test 'PROD_API_URL="https://api.test/"' ""

[ "$failures" -eq 0 ]
