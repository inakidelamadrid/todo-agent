#!/usr/bin/env bash
# Checks render.yaml (BE-130): no secret in it, every API setting accounted
# for, and web-only changes don't rebuild the API. One line per rule, exit 1
# if any is broken. Needs yq and jq; a missing tool is a failure.
#
# Usage: render-blueprint.test.sh [path/to/render.yaml]
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BLUEPRINT="${1:-$ROOT/render.yaml}"
SETTINGS="$ROOT/api/app/settings.py"
FAILURES=0

# Settings left out of render.yaml on purpose: Telegram is off at first, and
# APP_VERSION's default is fine.
OMITTED="APP_VERSION
TELEGRAM_ALLOWED_USER_ID
TELEGRAM_BOT_TOKEN
TELEGRAM_PLAYGROUND_ENABLED
TELEGRAM_WEBHOOK_SECRET"

die() { echo "FAIL $*"; exit 1; }

# report <rule> <problem>: an empty problem is a pass.
report() {
  if [ -z "$2" ]; then
    echo "ok   $1"
  else
    echo "FAIL $1: $2"
    FAILURES=$((FAILURES + 1))
  fi
}

# rule <name> <jq filter>: the filter prints true when the rule holds.
# Anything else, a jq error included, is a failure.
rule() {
  local result
  result=$(jq -r "$2" <<<"$JSON" 2>&1)
  if [ "$result" = true ]; then report "$1" ""; else report "$1" "got [$result]"; fi
}

command -v jq >/dev/null || die "jq is required (brew install jq)"
command -v yq >/dev/null || die "yq is required (brew install yq)"
[ -r "$BLUEPRINT" ] || die "can't read $BLUEPRINT"
[ -r "$SETTINGS" ] || die "can't read $SETTINGS"

JSON=$(yq -o=json '.' "$BLUEPRINT") || die "$BLUEPRINT is not valid YAML"
jq -es 'length == 1 and (.[0] | (.services | length) > 0 and (.databases | length) > 0)' \
  <<<"$JSON" >/dev/null 2>&1 || die "$BLUEPRINT needs one document with services and databases"

# Looks at the whole file, so a value in an environment group counts too.
# Names only: a value that shouldn't be here is never printed.
leaked=$(jq -r '[.. | objects | select(has("value") or has("previewValue")) | .key // "(no key)"]
  - ["APP_ENV", "DUMP_PARSER", "PYTHON_VERSION", "UV_VERSION"] | join(" ")' <<<"$JSON" 2>&1)
report "only the four plain settings have a value" "$leaked"

# The annotated fields of class Settings, in capitals, read as text.
fields=$(awk '/^class Settings/ { inside = 1; next } /^[^ \t#]/ { inside = 0 }
  inside && /^    [A-Za-z][A-Za-z0-9_]*[ ]*:/ { sub(/:.*/, ""); gsub(/ /, ""); print toupper($0) }' "$SETTINGS")
count=$(grep -c . <<<"$fields")
if [ "$count" -ge 10 ]; then
  report "settings.py lists its settings" ""
else
  report "settings.py lists its settings" "found $count, expected 10 or more"
fi

# Listed means it also says where the value comes from.
listed=$(jq -r '.services[].envVars[]
  | select(has("value") or .sync == false or has("fromDatabase")) | .key' <<<"$JSON" 2>/dev/null)
missing=$(grep -vxF -e "$listed" -e "$OMITTED" <<<"$fields" | tr '\n' ' ')
report "every setting is listed or omitted on purpose" "${missing% }"

rule "DUMP_PARSER is make or off" \
  '[.services[].envVars[] | select(.key == "DUMP_PARSER") | .value]
   | length > 0 and all(.[]; . == "make" or . == "off")'
rule "the database allows no outside connection" 'all(.databases[]; .ipAllowList == [])'
rule "the service and the database share a region" \
  '[.services[], .databases[] | .region] | unique | length == 1 and .[0] != null'
rule "the service deploys the production branch" 'all(.services[]; .branch == "production")'
rule "rootDir is api" 'all(.services[]; .rootDir == "api")'
rule "every build filter path starts with api/" \
  'all(.services[].buildFilter; (.paths | length) > 0
    and all((.paths + .ignoredPaths)[]; startswith("api/")))'

echo
if [ "$FAILURES" -gt 0 ]; then
  echo "render-blueprint: $FAILURES rule(s) broken"
  exit 1
fi
echo "render-blueprint: all rules hold"
