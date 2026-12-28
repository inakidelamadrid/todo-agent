# BE-154: Accept a dump that is already parsed

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** [BE-153-skip-repeated-dumps](BE-153-skip-repeated-dumps.md)
- **Can run in parallel with:** BE-147 to BE-152, BE-155
- **Public endpoint?** no
- **Review size:** ~40 lines, 2 files plus tests, ~8 min

## Goal

When `POST /inbox/dumps` includes `items`, the API stores them and doesn't call the parser.

## Why this ticket exists

make.com will have run `parse_dump` already. Parsing again would cost twice and could give a different answer.

## Read first

- `ParseDumpResult` and `CandidateItem` in `api/app/inbox/schemas.py`.
- `create_dump` in `api/app/inbox/router.py`.

## Design

- **Pattern:** the same strict schema at both doors, so make.com gets no extra trust.

## Packages

None new.

## Details

- `DumpIn.items`: optional, 1–20 `CandidateItem`. An empty list answers `422`.
- The route: with `items`, build a `ParseDumpResult` from them; without, call the parser as today.
- Unknown fields, unknown types and out-of-range values answer `422`, and nothing is saved.
- The log line for a dump never includes its text or items.

## Steps

1. The field.
2. The branch in the route.

## Tests

- `test_given_items_are_stored_without_calling_the_parser`
- `test_unknown_field_in_an_item_is_422_and_saves_nothing`
- `test_empty_and_oversized_lists_are_422`
- `test_items_with_a_repeated_source_ref_are_ignored`
- `test_without_items_the_parser_runs`

## Acceptance criteria

- [ ] An answer from `parse_dump` can be sent back unchanged as `items`
- [ ] The parser is never called when `items` is present
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

In `/docs`, post `{"rawText": "x", "source": "telegram", "items": [{"type": "task", "summary": "Call dentist"}]}`.

## Review guide

1. One schema for both sources.
2. The parser is skipped, not called and ignored.

## Out of scope

- The scenario that sends them → [BE-156-build-telegram-capture-scenario](BE-156-build-telegram-capture-scenario.md).

## Notes / log
