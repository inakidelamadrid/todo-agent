#!/usr/bin/env bash
# The web app's security headers (BE-165), printed for the build to write to
# web/dist/_headers. Runs on Netlify and in its tests; needs only bash and
# base64. The content policy is report-only: BE-169 enforces it later, once
# real use shows no violation. Netlify's header rules apply to our files,
# not to forwarded answers.
#
# The Clerk hosts come from Clerk's CSP docs, read on 2026-12-30: the FAPI
# hostname (it rides inside the publishable key), challenges.cloudflare.com,
# *.protect.clerk.com (with a :* port in connect-src: those hosts are served
# on other ports), img.clerk.com, blob: workers and inline styles. Read the
# page again when touching this; the list changes.
#
# Fail closed: a missing or odd key stops the build, so the current site
# stays up. The key or the host is never printed.

set -euo pipefail

# Collation decides what a-z means in pattern ranges: force byte order, so
# an uppercase letter can never sneak past a host check.
export LC_ALL=C

fail() { echo "✗ netlify-headers: $1" >&2; exit 1; }

key="${VITE_CLERK_PUBLISHABLE_KEY:-}"
[ -n "$key" ] || fail "VITE_CLERK_PUBLISHABLE_KEY is not set"

case "$key" in
  pk_test_*) rest="${key#pk_test_}" ;;
  pk_live_*) rest="${key#pk_live_}" ;;
  *) fail "VITE_CLERK_PUBLISHABLE_KEY must start with pk_test_ or pk_live_" ;;
esac

# The FAPI hostname rides on the key in base64, ending in $. Decode nothing
# that isn't the plain alphabet, so odd bytes never reach the policy text.
[[ "$rest" =~ ^[A-Za-z0-9_-]+={0,2}$ ]] ||
  fail "the part after the prefix must be base64"
host="$(printf '%s' "$rest" | base64 -d 2>/dev/null)" ||
  fail "the key does not decode to a host"
host="${host%\$}" # the payload ends in a literal $
case "$host" in
  "") fail "the key carries no host" ;;
  *[!a-z0-9.-]*) fail "the host must be a plain host name (a-z, 0-9, . and -)" ;;
esac

cat <<EOF
/*
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  X-Robots-Tag: noindex
  Content-Security-Policy-Report-Only: default-src 'self'; script-src 'self' $host https://challenges.cloudflare.com https://*.protect.clerk.com; connect-src 'self' $host https://*.protect.clerk.com:*; img-src 'self' data: https://img.clerk.com; style-src 'self' 'unsafe-inline'; font-src 'self' data:; worker-src 'self' blob:; frame-src https://challenges.cloudflare.com https://*.protect.clerk.com; form-action 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'

/assets/*
  Cache-Control: public, max-age=31536000, immutable
EOF
