# BE-150: `/me/tokens`: list, create and revoke

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §5.5
- **Assigned agent / harness / model:**
- **Depends on:** [BE-149-limit-to-3-active-tokens](BE-149-limit-to-3-active-tokens.md)
- **Can run in parallel with:** BE-151, BE-153, BE-154
- **Public endpoint?** no
- **Review size:** ~110 lines, 3 files plus tests, ~12 min

## Goal

A signed-in person can list, create and revoke their own tokens.

## Why this ticket exists

The Profile screen needs it. Only a person may do this: a token that could create tokens would survive being revoked.

## Read first

- `api/app/routes/me.py` and how `main.py` mounts it behind `require_user`.

## Design

- **Pattern:** thin controller behind the existing `require_user`.

## Packages

None new.

## Details

**`api/app/access_tokens/schemas.py`**, **`router.py`** (new), mounted in `main.py` with `dependencies=[Depends(require_user)]`.

| Route | Success | Errors |
|---|---|---|
| `GET /me/tokens` | `200`, a list | |
| `POST /me/tokens` | `201`, including `token` | `409` at the limit, `422` |
| `DELETE /me/tokens/{id}` | `204`, also when already revoked | `404` unknown or someone else's |

Request: `{"name": "make.com dev", "scopes": ["inbox:write"], "expiresInDays": 90}`

- `name`: 1–40 characters, trimmed. `scopes`: at least one, no repeats, known values only. `expiresInDays`: 30, 90 or 365.

Answer to `POST`, the only place the secret ever appears:

```json
{"id": "…", "name": "make.com dev", "lastFour": "x7Qa", "scopes": ["inbox:write"],
 "createdAt": "…", "expiresAt": "…", "lastUsedAt": null, "token": "tda_…"}
```

- `POST` answers with `Cache-Control: no-store`.
- `409`: `{"detail": "You already have 3 active tokens. Revoke one first."}`
- Someone else's token answers `404`, not `403`, so ids can't be probed.
- Log one line for creating and revoking, with the token's `id` only.

## Steps

1. Schemas.
2. The three routes.

## Tests

`api/tests/test_access_tokens_api.py`

- `test_secret_is_returned_once_and_never_listed`
- `test_fourth_token_is_409`
- `test_create_is_not_cacheable`
- `test_other_persons_token_is_404`
- `test_api_key_gets_403_on_every_route`
- `test_no_credentials_is_401_on_every_route`
- `test_logs_contain_no_token_or_name`

## Acceptance criteria

- [ ] The secret appears in one response and nowhere else
- [ ] Machines can't use any of these routes
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

The Profile screen ([FE-067-profile-screen](../frontend/FE-067-profile-screen.md)) is the easy way. Until then, the tests cover it: these routes need a Clerk session, not an API key.

## Review guide

1. `main.py`: `require_user`, not `require_principal`.
2. The list schema has no `token` or hash field.

## Out of scope

- Using a token to call the API → [BE-151-recognise-access-tokens](BE-151-recognise-access-tokens.md).

## Notes / log
