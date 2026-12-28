# BE-151: Recognise access tokens, and refuse them everywhere

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §5.5
- **Assigned agent / harness / model:**
- **Depends on:** [BE-149-limit-to-3-active-tokens](BE-149-limit-to-3-active-tokens.md)
- **Can run in parallel with:** BE-150, BE-153, BE-154
- **Public endpoint?** no
- **Review size:** ~100 lines, 3 files plus tests, ~15 min

## Goal

The API can tell a valid access token from a bad one. No route accepts it yet: valid answers `403`, bad answers `401`.

## Why this ticket exists

Opening the door and checking identity are two decisions. Merging the identity check first, with every route closed, means there is never a moment when a token can do everything.

## Read first

- `api/app/security.py`: `resolve_principal` and `require_principal`.
- `api/app/principal.py`.

## Design

- **Pattern:** a third kind of `Principal`, resolved in the one existing place.
- **Data flow:** bearer value → has our prefix? → hash → `find_by_hash` → pure checks → `TokenClient` or `Denied`.

## Packages

None new.

## Details

- `principal.py`: `TokenClient(user_id, token_id, scopes)`, frozen, added to `Principal`.
- `security.py`: a dependency looks the token up **only when the prefix matches**. Clerk and API-key requests make no extra query.
- A pure function decides, in this order:

| Case | Answer |
|---|---|
| Unknown, expired or revoked | `401`, the same body as today |
| The person isn't in `CLERK_ALLOWED_USER_IDS` | `403` |
| Valid | `TokenClient` |

- `require_principal` turns every `TokenClient` into `403` with `{"detail": "This token can't be used here"}`.
- A bearer value with our prefix is never sent to the Clerk check, and a bad one is never rescued by an `X-API-Key`. That is today's rule for bearers.
- `touch` updates `last_used_at` for a valid token.
- `require_user` and `require_admin` keep refusing anything that isn't a `User`, so they need no change. Test it anyway.

## Steps

1. The type and the pure function, with tests.
2. The lookup and `require_principal`.

## Tests

- `test_valid_token_is_403_on_every_protected_route`: walk `app.routes`, so new routes are covered too.
- `test_unknown_expired_and_revoked_tokens_are_401_with_the_same_body`
- `test_removed_person_is_403`
- `test_bad_token_with_a_valid_api_key_is_401`
- `test_clerk_and_api_key_requests_make_no_token_query`
- `test_token_never_reaches_me_or_admin_routes`

## Acceptance criteria

- [ ] No route accepts an access token yet
- [ ] Clerk sessions and API keys behave exactly as before
- [ ] A revoked token stops working on the next request
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

`make api-test`. With a token from Profile: `curl -i -H "Authorization: Bearer tda_…" localhost:8000/inbox` answers `403`.

## Review guide

1. The order of the checks.
2. The "every route" test: does it really find them all?
3. Is the token or its hash logged anywhere?

## Out of scope

- Allowing any route → [BE-152-allow-tokens-by-scope](BE-152-allow-tokens-by-scope.md).

## Notes / log
