#!/usr/bin/env bash
# Netlify build (BE-163): turns the repo into the folder Netlify publishes.
# Runs on Netlify and in its tests, with only bash 3.2, node and npm.
# Infra, not app: see CLAUDE.md, "Infra code: shell, not Python".
#
# Fail closed: every check runs before the build, and any doubt stops it, so
# Netlify keeps the current site. The build log may be public — never print
# the API's address or a key, and never use set -x.

set -euo pipefail

cd "$(dirname "$0")/.." || exit 1

fail() { echo "✗ netlify-build: $1" >&2; exit 1; }

# --- Checks, in order. Each failure names the setting, never its value. -----

# Netlify sets CONTEXT=production for a production build; anything else is a
# preview or branch deploy, which must publish nothing.
[ "${CONTEXT:-}" = "production" ] ||
  fail "CONTEXT must be 'production' (missing, or a preview or branch deploy)"

for tool in node npm; do
  command -v "$tool" >/dev/null 2>&1 || fail "$tool is required but missing"
done

# The build must use the exact Node version pinned for the whole repo.
[ -f .nvmrc ] || fail ".nvmrc is missing"
want="$(sed 's/^[vV]//; s/[[:space:]]//g' .nvmrc)"
have="$(node -v | sed 's/^v//')"
[ "$have" = "$want" ] ||
  fail "Node must be the exact version in .nvmrc; this build has another one (nvm install)"

# Not secret, but kept out of git and the bundle: host only, https only.
[ -n "${API_URL:-}" ] || fail "API_URL is not set"
url="${API_URL%/}" # one trailing slash is removed
[[ "$url" =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?$ ]] ||
  fail "API_URL must start with https:// and name a host, with no path, user or password"

# Everything named VITE_* ends up in the public bundle: the Clerk key must
# be a publishable one, and nothing else with that prefix may exist.
case "${VITE_CLERK_PUBLISHABLE_KEY:-}" in
  pk_test_* | pk_live_*) ;;
  *) fail "VITE_CLERK_PUBLISHABLE_KEY must start with pk_test_ or pk_live_" ;;
esac
extra="$(env | grep '^VITE_' | cut -d= -f1 || true)"
[ -z "$extra" ] || [ "$extra" = "VITE_CLERK_PUBLISHABLE_KEY" ] ||
  fail "environment holds '$extra': every VITE_* variable is published in the bundle, so remove it"

# --- Build. The API's address is unset: npm must never see it. ---------------
(
  cd web || exit 1
  unset API_URL
  npm ci --include=dev # build tools are development packages
  npm run build        # includes the type check
)

# --- The forwarding rule, written at build time (BE-162 proved it works). ----
mkdir -p web/dist
printf '/api/*  %s/:splat  200\n' "$url" > web/dist/_redirects

# --- Security headers, also written at build time (BE-165). ------------------
# The headers script reads the Clerk key straight from the settings and
# refuses anything odd, so a broken build publishes nothing: the text is
# staged outside web/dist and moved in only once complete.
headers_part="web/.headers-partial"
scripts/netlify-headers.sh > "$headers_part"
mv "$headers_part" web/dist/_headers

echo "✓ netlify-build: web/dist is ready"
