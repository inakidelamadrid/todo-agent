#!/usr/bin/env bash
# Tests for scripts/netlify-headers.sh with a made-up key. The host inside
# the key is invented (test.host.example), so the repo keeps no real Clerk
# host, and nothing here touches the network.
set -uo pipefail

export LC_ALL=C # pattern ranges behave the same everywhere

root="$(cd "$(dirname "$0")/../.." && pwd)"
script="$root/scripts/netlify-headers.sh"
host="test.host.example"
good_key="pk_test_$(printf '%s$' "$host" | base64)"

failures=0

# check <name> <output file?> <ok|refused> [VAR=value ...]
check() {
  name="$1"; want="$2"; shift 2
  local out status=0 bad=""
  out="$(env "$@" VITE_CLERK_PUBLISHABLE_KEY="${KEY:-}" "$script" 2>&1)" || status=$?
  if [ "$want" = ok ] && [ "$status" -ne 0 ]; then
    bad="exit $status"
  elif [ "$want" = refused ] && [ "$status" -eq 0 ]; then
    bad="not refused"
  fi
  if [ -n "$bad" ]; then
    echo "✗ netlify-headers: $name ($bad)"; failures=$((failures + 1))
    return
  fi
  if [ "$want" = ok ]; then
    printf '%s\n' "$out" > "$tmp_out"
    echo "✓ netlify-headers: $name"
  fi
}

tmp_out="$(mktemp)"
trap 'rm -f "$tmp_out"' EXIT

# --- Policy from a good key --------------------------------------------------
KEY="$good_key" check "a good key prints the file" ok
if [ ! -s "$tmp_out" ]; then
  echo "✗ netlify-headers: no output"; failures=$((failures + 1))
else
  [ "$(grep -o "$host" "$tmp_out" | wc -l | tr -d '[:space:]')" = 2 ] ||
    { echo "✗ netlify-headers: the host must appear twice (script-src, connect-src)"; failures=$((failures + 1)); }
  echo "✓ netlify-headers: the policy host matches the key"
  for header in \
    'Strict-Transport-Security: max-age=31536000' \
    'X-Content-Type-Options: nosniff' \
    'X-Frame-Options: DENY' \
    'Referrer-Policy: no-referrer' \
    'Permissions-Policy: camera=(), microphone=(), geolocation=()' \
    'X-Robots-Tag: noindex'; do
    grep -qF -- "$header" "$tmp_out" || { echo "✗ netlify-headers: missing $header"; failures=$((failures + 1)); }
  done
  echo "✓ netlify-headers: the plain headers are present"
  # The policy is one line, report-only, and holds every directive to its end.
  grep -qE "^  Content-Security-Policy-Report-Only: default-src 'self'; .*frame-ancestors 'none'\$" "$tmp_out" &&
    echo "✓ netlify-headers: the policy is one line and report-only" ||
    { echo "✗ netlify-headers: the policy line is missing, named wrongly or wrapped"; failures=$((failures + 1)); }
  # script-src never allows inline or eval: take the text between script-src
  # and the next semicolon.
  script_src="$(sed -n 's/.*script-src \([^;]*\);.*/\1/p' "$tmp_out")"
  case "$script_src" in
    *unsafe-inline* | *unsafe-eval*)
      echo "✗ netlify-headers: script-src allows $script_src"; failures=$((failures + 1)) ;;
  esac
  grep -qF "style-src 'self' 'unsafe-inline'" "$tmp_out" ||
    { echo "✗ netlify-headers: style-src lost its one allowed inline"; failures=$((failures + 1)); }
  echo "✓ netlify-headers: script-src allows neither unsafe-inline nor unsafe-eval"
  [ "$(grep -c 'Cache-Control' "$tmp_out")" = 1 ] &&
    grep -q '^/assets/\*$' "$tmp_out" &&
    echo "✓ netlify-headers: Cache-Control appears once, under /assets/*" ||
    { echo "✗ netlify-headers: Cache-Control must appear once, under /assets/*"; failures=$((failures + 1)); }
  # Fixed hosts, exactly as Clerk's page lists them.
  for fixed in "https://challenges.cloudflare.com" "https://*.protect.clerk.com" "https://*.protect.clerk.com:*" "https://img.clerk.com" "blob:"; do
    grep -qF -- "$fixed" "$tmp_out" || { echo "✗ netlify-headers: missing the clerk host $fixed"; failures=$((failures + 1)); }
  done
  echo "✓ netlify-headers: the clerk hosts match the page (read 2026-12-30)"
fi

# --- Refusals ----------------------------------------------------------------
# check <name> refused [VAR=value ...] — KEY holds the key to refuse.
bad_key() { KEY="$1" check "$2" refused; }
bad_key "" "no key"
bad_key "sk_test_abc" "a secret key"
bad_key "pk_..." "an odd prefix"
bad_key "pk_test_!!!" "not base64"
bad_key "pk_test_$(printf 'a b$' | base64)" "a space in the host"
bad_key "pk_test_$(printf 'a;b$' | base64)" "a semicolon in the host"
bad_key "pk_test_$(printf 'a%0Ab$' | base64)" "a new line in the host"
bad_key "pk_test_$(printf '$' | base64)" "no host at all"
bad_key "pk_test_$(printf 'Test.host$' | base64)" "an uppercase host"
bad_key "pk_test_$(printf 'a/b$' | base64)" "a slash in the host"

[ "$failures" -eq 0 ]
