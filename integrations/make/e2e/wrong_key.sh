#!/usr/bin/env bash
# A request with a wrong key must be refused. Also check that Make shows no new run.
set -u
: "${MAKE_PARSE_DUMP_URL:?set MAKE_PARSE_DUMP_URL}"

status=$(curl --silent --output /dev/null --write-out '%{http_code}' --max-time 25 \
  --request POST "$MAKE_PARSE_DUMP_URL" \
  --header 'x-make-apikey: not-the-key' \
  --header 'content-type: application/json' \
  --data '{"rawText":"wrong key test","today":"2026-12-25","timezone":"America/Mexico_City","languages":["es","en"]}')

case "$status" in
  401 | 403) echo "ok: refused with $status" ;;
  *) echo "FAIL: expected 401 or 403, got $status"; exit 1 ;;
esac
