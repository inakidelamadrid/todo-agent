#!/usr/bin/env bash
# Checks netlify.toml (BE-166): only the three build settings, both netlify
# scripts executable on disk, and no address, NODE_VERSION or second source
# anywhere — comments included. One line per rule, exit 1 when one is broken.
# Needs yq and jq; a missing tool is a failure, never a skip.
#
# Usage: netlify-site.test.sh [path/to/netlify.toml]

set -uo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SITE="${1:-$ROOT/netlify.toml}"
FAILURES=0

die() { echo "FAIL $*"; exit 1; }

report() {
  if [ -z "$2" ]; then
    echo "ok   $1"
  else
    echo "FAIL $1: $2"
    FAILURES=$((FAILURES + 1))
  fi
}

command -v jq >/dev/null || die "jq is required (brew install jq)"
command -v yq >/dev/null || die "yq is required (brew install yq)"
[ -r "$SITE" ] || die "can't read $SITE"

JSON=$(yq -p toml -o json '.' "$SITE") || die "$SITE is not valid TOML"
report "the file is valid TOML" ""

rule() {
  local result
  result=$(jq -r "$2" <<<"$JSON" 2>&1)
  if [ "$result" = true ]; then report "$1" ""; else report "$1" "got [$result]"; fi
}

rule "the only section is build" 'keys == ["build"]'
rule "build holds exactly command, ignore and publish" \
  '.build | (keys | sort) == ["command", "ignore", "publish"]'
rule "the build command is the committed script" '.build.command == "scripts/netlify-build.sh"'
rule "the ignore rule is the committed script" '.build.ignore == "scripts/netlify-ignore.sh"'
rule "publish is web/dist" '.build.publish == "web/dist"'

for script in netlify-build.sh netlify-ignore.sh; do
  if [ -x "$ROOT/scripts/$script" ]; then
    report "$script is present and executable" ""
  else
    report "$script is present and executable" "missing or not executable"
  fi
done

# Addresses and node versions never appear, not even in a comment.
grep -q '://' "$SITE" && report "no address anywhere, comments included" "a :// appears" ||
  report "no address anywhere, comments included" ""
grep -qi 'NODE_VERSION' "$SITE" && report ".nvmrc stays the only node source" "a second source appears" ||
  report ".nvmrc stays the only node source" ""

echo
if [ "$FAILURES" -gt 0 ]; then
  echo "netlify-site: $FAILURES rule(s) broken"
  exit 1
fi
echo "netlify-site: all rules hold"
