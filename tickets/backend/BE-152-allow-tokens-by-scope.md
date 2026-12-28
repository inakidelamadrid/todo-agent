# BE-152: Let a token use only what its scope allows

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §5.5
- **Assigned agent / harness / model:**
- **Depends on:** [BE-151-recognise-access-tokens](BE-151-recognise-access-tokens.md)
- **Can run in parallel with:** BE-150, BE-154
- **Public endpoint?** no
- **Review size:** ~50 lines, 2 files plus tests, ~10 min

## Goal

A token with `inbox:write` can call `POST /inbox/dumps` and nothing else.

## Why this ticket exists

make.com will hold this token. If it leaks, the damage should stop at "someone adds junk to my inbox".

## Read first

- `require_principal` after [BE-151-recognise-access-tokens](BE-151-recognise-access-tokens.md).
- Routers are mounted with the auth dependency once, in `main.py`. So the scope rule must live in that same dependency, not in the routes.

## Design

- **Pattern:** an allowlist in one table. A route that isn't listed refuses tokens.

## Packages

None new.

## Details

**`api/app/access_tokens/scopes.py`** (new, pure):

```python
TOKEN_ROUTES: Mapping[tuple[str, str], Scope] = MappingProxyType({
    ("POST", "/inbox/dumps"): Scope.INBOX_WRITE,
})

def token_may_call(scopes: frozenset[Scope], method: str, route_path: str) -> bool
```

- `require_principal` passes the matched route's **template**, not the URL typed by the caller, so tricks with slashes or encoding can't match. Read it from the request's route, and prove with a test that it is the full path for a mounted router.
- Missing scope answers `403`, as in [BE-151-recognise-access-tokens](BE-151-recognise-access-tokens.md).

## Steps

1. The table and the function.
2. The check in `require_principal`.

## Tests

- `test_inbox_token_can_add_a_dump`
- `test_inbox_token_is_403_on_every_other_route`: the walk from [BE-151-recognise-access-tokens](BE-151-recognise-access-tokens.md), minus the table.
- `test_token_cannot_read_the_inbox_it_writes_to`
- `test_every_listed_route_exists`: a renamed route fails the test instead of silently closing.
- `test_url_tricks_do_not_match`

## Acceptance criteria

- [ ] Exactly one route accepts access tokens
- [ ] A new route refuses tokens by default
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

With a token: `POST /inbox/dumps` answers `201`; `GET /inbox`, `/bills` and `/me/tokens` answer `403`.

## Review guide

1. The table: one line.
2. Where the path comes from.

## Out of scope

- Expense scopes: add them when something needs them.

## Notes / log
