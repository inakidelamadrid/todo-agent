# BE-153: A repeated message doesn't create a second dump

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** BE-147 to BE-152, BE-155
- **Public endpoint?** no
- **Review size:** ~90 lines, 4 files plus migration and tests, ~12 min

## Goal

`POST /inbox/dumps` with a `sourceRef` it has already seen returns the original items and creates nothing.

## Why this ticket exists

make.com and Telegram both retry. With this, retrying is always safe.

## Read first

- `create_dump` in `api/app/inbox/router.py` and `save_dump_with_items` in `repository.py`.
- `claim_update` in `api/app/telegram/repository.py`: insert with `ON CONFLICT DO NOTHING`.

## Design

- **Pattern:** idempotency key, enforced by a unique column.

## Packages

None new.

## Details

- `DumpIn.source_ref`: optional, `^telegram:-?\d{1,20}:\d{1,20}$` (chat, then message).
- `Dump.source_ref`: `String(60)`, null, unique. Migration message: `add source ref to dumps`.
- The route:
  1. With a `sourceRef` that exists: `200` with that dump's items, and no call to the parser.
  2. Otherwise parse and save: `201`, as today.
  3. If another request saved the same `sourceRef` meanwhile, return its items with `200`.
- Items come back as they are now, even if some were already accepted.
- Without a `sourceRef`, nothing changes. Two equal texts from the web are two dumps.

## Steps

1. The column and the field.
2. The repository, with the conflict case.
3. The route.

## Tests

- `test_repeat_returns_the_same_items_with_200`
- `test_repeat_does_not_call_the_parser`
- `test_two_simultaneous_requests_create_one_dump`
- `test_bad_source_ref_is_422`
- `test_same_text_without_a_ref_creates_two_dumps`

## Acceptance criteria

- [ ] One `sourceRef`, one dump, even with simultaneous requests
- [ ] The web app's requests behave as before
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

In `/docs`, send the same body twice with `"sourceRef": "telegram:1:1"`: first `201`, then `200` with the same ids.

## Review guide

1. The conflict case: does it leave a dump without items?

## Out of scope

- Accepting parsed items → [BE-154-accept-parsed-items](BE-154-accept-parsed-items.md).

## Notes / log
