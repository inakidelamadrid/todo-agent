#!/usr/bin/env bash
# Start the local web app against the production API (make web-prod).
# Reads PROD_API_URL from web/.env.local, then web/.env. It is a separate name
# from API_URL, so `make web-dev` always stays on the local API.
# The address is never printed.
set -euo pipefail

cd "$(dirname "$0")/.."

fail() {
  echo "✗ $1" >&2
  echo "  Add this line to web/.env.local (or web/.env; both are gitignored):" >&2
  echo "  PROD_API_URL=https://<the service's address in Render>" >&2
  exit 1
}

# Last PROD_API_URL in one file, without quotes, spaces or a trailing slash.
read_url() {
  [ -f "$1" ] || return 0
  sed -n 's/^[[:space:]]*PROD_API_URL[[:space:]]*=//p' "$1" | tail -n 1 |
    tr -d "\"'[:space:]" | sed 's#/*$##'
}

url="$(read_url web/.env.local)"
[ -n "$url" ] || url="$(read_url web/.env)"

[ -n "$url" ] || fail "PROD_API_URL is not set."
# https only: every request carries the owner's session token.
[[ "$url" =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?$ ]] ||
  fail "PROD_API_URL must be https:// and a host, with no path."

echo "⚠ PRODUCTION: everything you change here is real data."
echo "  Open http://localhost:5173 (not 127.0.0.1, or sign-in fails)."
echo "  The first request can take a minute while the API wakes up."

cd web
# A variable from the shell wins over the .env files in Vite's loadEnv.
API_URL="$url" exec npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
