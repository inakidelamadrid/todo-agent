# BE-114: Fix: fallback item for dumps over 120 characters

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-003: Brain-dump inbox + "What now?"](../../Epics/EPIC-003-brain-dump-inbox-what-now.md) §5.2 · Milestone M4 ([outline](../../outlines/Phase_1_outline_EPIC-003.md))
- **Assigned agent / harness / model:**
- **Depends on:** BE-093, BE-095 (both merged)
- **Can run in parallel with:** BE-113
- **Public endpoint?** no
- **Review size:** ~50 lines, 3 files, ~5 min
- **Found by:** Signal review [`reviews/2026-11-28-6f1a06a.md`](../../reviews/2026-11-28-6f1a06a.md), Finding 1

## Goal

`POST /inbox/dumps` with any valid `rawText` (1–4000 characters) returns `201` and saves the dump, even when the parser fails or isn't configured.

## Why this ticket exists

`fallback_result(raw_text)` puts the whole text into `TaskCandidate.summary`, which allows at most 120 characters. For longer text it raises `ValidationError` inside the router's `except` block, so the request returns `500`, the transaction rolls back and the raw dump is lost. `get_parser` always returns `unconfigured_parser` today, so **every** dump over 120 characters fails. M5 Quick add sends multi-line text, so this blocks M5.

Reproduce: `fallback_result("x" * 121)` → `ValidationError: summary — Value should have at most 120 items`.

## Read first

- `api/app/inbox/domain.py` (`fallback_result`), `api/app/inbox/router.py` (`create_dump`), `api/app/inbox/schemas.py` (`SUMMARY_MAX`, `RAW_TEXT_MAX`).

## Design

- **Pattern:** Plain function. Shorten the text once, in the pure domain layer; the router stays as it is.

## Packages

None new.

## Details

**Files:** `api/app/inbox/domain.py` (changed), `api/tests/test_inbox/test_domain.py` (changed), `api/tests/test_inbox/test_api.py` (changed).

- New pure `shorten(text: str, limit: int = SUMMARY_MAX) -> str`:
  - Text at or under `limit` comes back unchanged.
  - Longer text is cut at the last whitespace at or before `limit - 1` and gets `…` added, so the result is at most `limit` characters.
  - With no whitespace in that window (one long word or URL), cut hard at `limit - 1` and add `…`.
  - Collapse newlines to single spaces first, so the summary reads as one line.
- `fallback_result` uses `shorten(raw_text)` for `summary`. The full text stays on the `dumps` row; nothing else changes.

## Steps

1. `shorten` and its tests.
2. Use it in `fallback_result`; add the API regression tests.

## Tests

- `test_shorten_keeps_text_at_limit` (exactly 120 characters, unchanged)
- `test_shorten_cuts_on_word_boundary_with_ellipsis` (121+ characters, ends with `…`, length ≤ 120)
- `test_shorten_hard_cuts_a_single_long_word`
- `test_shorten_collapses_newlines`
- `test_fallback_result_accepts_max_raw_text` (`"x " * 2000`, i.e. 4000 characters)
- `test_long_dump_without_parser_returns_201_and_saves_dump` (API, `rawText` of 4000 characters → `201`, one low-confidence item, the dump's `raw_text` is the full text)

## Acceptance criteria

- [ ] `POST /inbox/dumps` with 121 and 4000 characters returns `201` with the parser unconfigured and with a failing parser
- [ ] The saved dump keeps the full, untruncated `rawText`
- [ ] The fallback item's `summary` is at most 120 characters and ends with `…` when cut
- [ ] Endpoints reject requests without a valid API key (existing tests still pass)
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

With no parser configured, run `make api-dev`, then:

```bash
curl -s -X POST http://127.0.0.1:8000/inbox/dumps -H "X-API-Key: $KEY" -H 'Content-Type: application/json' \
  -d "{\"rawText\":\"$(python3 -c 'print("call the dentist about the crown " * 10)')\"}" | python3 -m json.tool
```

`201`, one item whose `summary` ends with `…`. Then `GET /inbox` lists it.

## Review guide

1. `shorten` is pure and never returns more than `limit` characters.
2. The router's `except` path can no longer raise for valid input.

## Out of scope

- Showing the full original text on the inbox card: FE-038 reads it from the dump (or a later `sourceSpan` field), not from `summary`.
- The task-snooze timezone and the `GET /inbox` 401 test (Findings 2 and 3 in the review): separate tickets if wanted.

## Notes / log
