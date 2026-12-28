# BE-148: `personal_access_tokens` table

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §6
- **Assigned agent / harness / model:**
- **Depends on:** [BE-147-generate-and-hash-access-tokens](BE-147-generate-and-hash-access-tokens.md)
- **Can run in parallel with:** BE-153, BE-154, BE-155
- **Public endpoint?** no
- **Review size:** ~50 lines, 2 files plus migration and tests, ~6 min

## Goal

Tokens can be stored without storing the secret.

## Why this ticket exists

A migration is easier to review alone.

## Read first

- `api/app/telegram/playground/models.py`: a small table keyed by a Clerk user ID.
- `api/migrations/env.py`: import the new models module there.

## Packages

None new.

## Details

**`api/app/access_tokens/models.py`** (new): `PersonalAccessToken`.

| Column | Type | Rules |
|---|---|---|
| `id` | UUID | primary key |
| `user_id` | `String(64)` | Clerk user ID, indexed |
| `name` | `String(40)` | CHECK 1–40 |
| `token_hash` | `String(64)` | unique |
| `last_four` | `String(4)` | |
| `scopes` | `ARRAY(String(30))` | CHECK at least one |
| `created_at` | timestamptz | server default |
| `expires_at` | timestamptz | not null |
| `last_used_at`, `revoked_at` | timestamptz | null |

There is no column for the secret. Rows are never deleted, only revoked, so there is a record of what existed.

## Steps

1. The model, the import and the migration.

## Tests

- `test_duplicate_hash_is_refused`
- `test_token_without_scopes_is_refused`
- `test_expiry_is_required`

## Acceptance criteria

- [ ] The migration works in both directions
- [ ] No column can hold the token itself
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

`make api-migrate db=test`, then `\d personal_access_tokens` in `make db-psql db=test`.

## Review guide

1. The columns: anything sensitive?

## Out of scope

- Queries → [BE-149-limit-to-3-active-tokens](BE-149-limit-to-3-active-tokens.md).

## Notes / log
