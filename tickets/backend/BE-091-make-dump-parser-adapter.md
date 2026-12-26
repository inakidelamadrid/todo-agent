# BE-091: Make adapter for DumpParser

- **Status:** blocked (Make run book not complete)
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-003: Brain-dump inbox + "What now?"](../../Epics/EPIC-003-brain-dump-inbox-what-now.md) §5.2 · Milestone M8 ([outline](../../outlines/Phase_1_outline_EPIC-003.md))
- **Assigned agent / harness / model:**
- **Depends on:** BE-038, BE-041 (BE-090 and BE-113 are merged)
- **Can run in parallel with:** M9–M11 tickets
- **Public endpoint?** no
- **Review size:** ~110 lines, 8 files, ~12 min

> **⛔ Do not start this ticket until the run book is complete.**
> The [Make run book](https://docs.google.com/document/d/1Cz1HYFp9CR3d-_2G2cZE1G6QpDTNHF5aK0SGBGfb-lU/edit) is the "Run book" section of the plan. Every item must be checked, and its last line must read `Run book status: COMPLETE`.
> Only Nacho checks items off or changes that line. If you can't open the run book, or can't see the boxes, treat it as unchecked: stop and ask Nacho. The full rule is in the root `CLAUDE.md`, "Make gate".

## Goal

With `DUMP_PARSER=make`, the API sends each dump to the `parse_dump` scenario in Make and validates the answer against `ParseDumpResult`.

## Why this ticket exists

The real parser. It uses the Make client (BE-038) and plugs into the port from BE-090, so no inbox code changes.

## Read first

- `api/app/make/client.py` (BE-038).
- `api/scripts/export_make_schemas.py` and `integrations/make/README.md` (BE-041).
- `api/app/inbox/parser.py` (BE-090), and `create_dump` in `api/app/inbox/router.py`: any parser exception already becomes a fallback item.

## Design

- **Pattern:** Adapter (implements the `DumpParser` port) + anti-corruption (Make's JSON becomes `ParseDumpResult` at the edge).

## Packages

None new.

## Details

**Files**

- `api/app/inbox/parsers/make.py` (new), next to the fake.
- `api/app/inbox/schemas.py` (changed): `ParseDumpRequest`, frozen, camelCase.
- `api/app/settings.py`, `api/.env.example` (changed): `dump_parser` becomes `off` | `dev` | `make`. The value `n8n` is removed; it never did more than `off`.
- `api/app/main.py` (changed): `make` selects this adapter. When `MAKE_WEBHOOK_KEY` or `MAKE_PARSE_DUMP_URL` is missing, startup fails and names the missing setting, never a value.
- `api/scripts/export_make_schemas.py` (changed) and `integrations/make/schemas/` (regenerated): adds `parse_dump.request.schema.json`.
- `api/tests/test_make_dump_parser.py` (new).

```python
def make_dump_parser(http: httpx2.AsyncClient, url: str, key: str) -> DumpParser
```

- Body: `{"rawText": "…", "today": "2026-12-23", "timezone": "America/Mexico_City", "languages": ["es", "en"]}`.
- Timeout 20 s. The 10 s target is end to end; the fallback covers slow runs.
- A schema failure raises `MakeError` with kind `schema`, `from None`, because Pydantic errors repeat the dump text.
- **Address port (from review `74ed4a3`):** `_is_make_webhook_url` in `settings.py` accepts `https://hook.us1.make.com:abc/s`, and `post_to_make` then raises `httpx2.InvalidURL`, not `MakeError`. Read `parsed.port` inside the function's existing `try`, so a malformed or out-of-range port is refused at startup.
- `DumpSource.N8N` in the database stays: removing it needs a migration and gains nothing.

## Steps

1. Adapter + `MockTransport` tests.
2. Settings and lifespan selection.
3. Request schema export and regenerate.

## Tests

- `test_sends_dump_with_today_and_timezone`
- `test_valid_response_returns_result`
- `test_extra_field_in_response_raises_schema_error`
- `test_schema_error_has_no_dump_text`
- `test_make_failure_saves_a_fallback_item` (through `POST /inbox/dumps`)
- `test_startup_names_missing_settings`
- `test_malformed_port_is_rejected`: ports `abc` and `99999`, in `api/tests/test_make_client.py`
- BE-041's staleness test covers the new schema file.

## Acceptance criteria

- [ ] `make make-schemas` produces no diff after the change
- [ ] Any Make failure becomes one fallback item, never a 500
- [ ] A `MAKE_PARSE_DUMP_URL` with a malformed port is refused at startup, without showing the address
- [ ] `DUMP_PARSER=off` still works with no Make settings
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

```bash
make make-schemas && git status --short integrations/   # clean
cd api && uv run pytest -k make_dump_parser -v
```

The end-to-end check against the real scenario is BE-112.

## Review guide

1. Startup rules in `main.py`.
2. Errors carry the kind only.

Things that should *not* be in the diff: blueprint JSON (BE-112); removing the n8n container (BE-117).

## Out of scope

- The Make scenario → BE-112.

## Notes / log

The agent adds progress notes, decisions and open questions here.

- 2026-12-23: rewritten for Make. The n8n version is in the git history.
- 2026-12-25: added the address port check, found in review `74ed4a3`.
