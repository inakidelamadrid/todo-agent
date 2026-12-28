# BE-159: Drop the `telegram_updates` table

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §4, §6
- **Assigned agent / harness / model:**
- **Depends on:** [BE-158-remove-telegram-webhook-code](BE-158-remove-telegram-webhook-code.md)
- **Can run in parallel with:** BE-160
- **Public endpoint?** no
- **Review size:** ~30 lines, 2 files plus migration, ~5 min

## Goal

The table that recorded incoming updates is gone.

## Why this ticket exists

It goes one release after the code that used it. While a deploy runs, the previous version is still serving, so a table can't disappear in the same release as its last user (EPIC-014 §5.2).

## Read first

- `api/migrations/versions/9bfe63c48eed_create_telegram_updates.py`: the downgrade must recreate exactly this.

## Packages

None new.

## Details

- Migration message: `drop telegram updates`. The downgrade recreates the empty table.
- Remove `TelegramUpdate` and `UpdateKind`. If `api/app/telegram/models.py` is then empty, remove it and its import in `api/migrations/env.py`, unless BE-029 already added the outbox table there.
- The rows held only metadata, never message text, so nothing worth keeping is lost.

## Tests

- `test_upgrade_and_downgrade_round_trip`

## Acceptance criteria

- [ ] The table is gone after `make api-migrate`
- [ ] If production exists, [BE-158-remove-telegram-webhook-code](BE-158-remove-telegram-webhook-code.md) was released before this merges to `production`
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

`make api-migrate`, then `\dt` in `make db-psql`.

## Review guide

1. The migration drops one table.

## Out of scope

- `playground_actions`, which is still used.

## Notes / log
