# BE-149: Save, list and revoke tokens, at most 3 active

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §5.5
- **Assigned agent / harness / model:**
- **Depends on:** [BE-148-create-access-tokens-table](BE-148-create-access-tokens-table.md)
- **Can run in parallel with:** BE-153, BE-154, BE-155
- **Public endpoint?** no
- **Review size:** ~90 lines, 1 file plus tests, ~12 min

## Goal

A person can never have more than 3 active tokens, even when two requests arrive together.

## Why this ticket exists

"Count, then insert" lets two simultaneous requests both count 2 and both insert. The fix is one line, but it deserves its own test.

## Read first

- `api/app/telegram/repository.py`: `claim_update`, another function that must be safe under simultaneous calls.
- **Advisory lock:** `pg_advisory_xact_lock(key)` makes other transactions asking for the same key wait until this one ends. We lock per person, so nobody else waits.

## Design

- **Pattern:** repository, returning a value for the expected refusal instead of raising.

## Packages

None new.

## Details

**`api/app/access_tokens/repository.py`** (new):

```python
MAX_ACTIVE_TOKENS = 3

class LimitReached: ...     # frozen marker value

async def create_token(session, *, user_id, name, scopes, expires_at, new: NewToken, now) -> PersonalAccessToken | LimitReached
async def list_tokens(session, user_id: str) -> list[PersonalAccessToken]   # not revoked, newest first; expired ones included
async def revoke_token(session, user_id: str, token_id: UUID, now) -> bool  # False when it isn't this person's
async def find_by_hash(session, token_hash: str) -> PersonalAccessToken | None
async def touch(session, token, now) -> None    # last_used_at, at most once a minute
```

- `create_token`: take the lock for `user_id`, count active tokens (`revoked_at` is null and `expires_at > now`), then insert.
- `revoke_token` on a token already revoked returns `True` and keeps the first time.

## Steps

1. Create with the limit.
2. List, revoke, find, touch.

## Tests

- `test_fourth_active_token_is_refused`
- `test_revoked_and_expired_tokens_do_not_count`
- `test_two_simultaneous_creates_cannot_exceed_the_limit`: two sessions, two connections.
- `test_people_have_separate_limits`
- `test_cannot_revoke_someone_elses_token`
- `test_touch_writes_at_most_once_a_minute`

## Acceptance criteria

- [ ] The simultaneous test fails without the lock and passes with it
- [ ] Every function that lists or changes tokens filters by `user_id`
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

`make api-test`.

## Review guide

1. `create_token`: the lock comes before the count.
2. `revoke_token`: whose token?

## Out of scope

- Routes → [BE-150-manage-tokens-routes](BE-150-manage-tokens-routes.md).

## Notes / log
