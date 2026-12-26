# BE-119: Log why a dump fell back

- **Status:** done
- **Priority:** (for Nacho to set; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-003: Brain-dump inbox + "What now?"](../../../Epics/EPIC-003-brain-dump-inbox-what-now.md) §5.2 · Milestone M8 ([outline](../../../outlines/Phase_1_outline_EPIC-003.md))
- **Assigned agent / harness / model:**
- **Depends on:** none (BE-091 is merged)
- **Can run in parallel with:** BE-112, BE-118, BE-120
- **Public endpoint?** no (no new endpoint)
- **Review size:** ~15 lines + tests, 3 files, ~8 min

## Goal

When a dump parser fails, the API writes one warning that says what kind of failure it was, and never any of the dump's text.

## Why this ticket exists

`create_dump` catches every parser exception and saves a fallback item without a trace. A wrong webhook key, a timeout and an answer that fails the schema all look the same: one low-confidence item. `MakeError` already carries a safe `kind`, but nothing records it. Found in review `47302e2`, finding 2. Having it before BE-118 makes that ticket's failure checks easier to read.

## Read first

- `create_dump` in `api/app/inbox/router.py`.
- `api/app/inbox/parser.py`: `unconfigured_parser`.
- `api/app/make/client.py`: `MakeError`.
- `api/app/telegram/webhook.py`: the logging style to follow (`logger = logging.getLogger(__name__)`, short event names).

## Design

- **Pattern:** log at the edge, in the route. The inbox doesn't import anything from `app.make`.

## Packages

None new.

## Details

**Files**

- `api/app/inbox/parser.py` (changed): `class ParserNotConfigured(RuntimeError)`, raised by `unconfigured_parser` in place of `RuntimeError`.
- `api/app/inbox/router.py` (changed): the warning.
- `api/tests/test_inbox/test_api.py` (changed).

| What happens | Log |
|---|---|
| `ParserNotConfigured` (`DUMP_PARSER=off`) | nothing: it is the normal state, not a failure |
| Any other exception | `WARNING inbox.parser_failed <exception class name> <kind>` |

- `kind` is `getattr(error, "kind", "-")`, so `MakeError` gives `timeout`, `network`, `status`, `not-json` or `schema`.
- **Never** log the exception's message, its traceback (`logger.exception`, `exc_info`) or the dump. Other exceptions can repeat the text.
- The response doesn't change: still `201` with one fallback item.

## Steps

1. `ParserNotConfigured`.
2. The two `except` branches in `create_dump`.
3. Tests.

## Tests

With `caplog`:

- `test_parser_failure_logs_class_and_kind`: a parser that raises `MakeError("parse_dump", "timeout")` gives one warning containing `MakeError` and `timeout`.
- `test_parser_failure_log_has_no_dump_text`: a parser that raises `RuntimeError(raw_text)`; neither the text nor a traceback is in the log.
- `test_unconfigured_parser_logs_nothing`
- The existing fallback tests still pass unchanged.

## Acceptance criteria

- [ ] Each parser failure writes exactly one warning with the exception class and kind
- [ ] The dump, the webhook address and the key never appear in it
- [ ] `DUMP_PARSER=off` writes no warning
- [ ] The response is unchanged
- [ ] Tests pass (`make api-test`)

## How to verify by hand

```bash
cd api && uv run pytest -k "parser_failure or unconfigured_parser" -v
```

Against make.com: during BE-118, a wrong webhook key should log `MakeError status`.

## Review guide

1. The `except` order in `create_dump`: `ParserNotConfigured` first.
2. Only the class name and `kind` reach the logger.

Things that should *not* be in the diff: retries; a logging configuration; changes to `app/make/`.

## Out of scope

- Showing the reason in the web app.
- Metrics or alerts.

## Notes / log

The agent adds progress notes, decisions and open questions here.

- 2026-12-25: written by Signal in review `47302e2`, at Nacho's request.
- 2026-12-25: merged in PR #72. Reviewed by Signal in sweep `2b4c626`. The PR also adds one startup line, `app.starting app_env=… dump_parser=…`, which this ticket did not ask for.
