# FE-066: Access token types and client

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §5.6
- **Assigned agent / harness / model:**
- **Depends on:** [BE-150-manage-tokens-routes](../backend/BE-150-manage-tokens-routes.md)
- **Can run in parallel with:** FE-070, FE-071
- **Review size:** ~80 lines, 3 files plus tests, ~8 min

## Goal

The web app can list, create and revoke tokens, and describe each one's state.

## Why this ticket exists

The Profile screen stays simple if the rules are already tested.

## Read first

- `web/src/features/auth/session.ts` and `web/src/features/bills/api/client.ts`.

## Packages

None new.

## Details

- `web/src/features/profile/model/tokens.ts` (new, pure):
  - `AccessToken` (`readonly`, no secret) and `CreatedToken = { token: AccessToken; secret: string }`.
  - `tokenState(token, now)`: `active`, `expiring` (14 days or less) or `expired`.
  - `activeCount(tokens, now)`, `MAX_TOKENS = 3`, `canCreate(tokens, now)`.
  - `describeExpiry(token, now)`: "Expires in 12 days", "Expired Dec 3".
- `web/src/features/profile/api/client.ts` (new): `listTokens`, `createToken`, `revokeToken`. `createToken` separates the secret from the token, so the secret never ends up in a list.

## Tests

- `14 days left is expiring, 15 is active`
- `expired tokens don't count toward the limit`
- `createToken keeps the secret out of the token`
- `the limit answers as an ApiError with status 409`

## Acceptance criteria

- [ ] The type of a listed token has no field for the secret
- [ ] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [ ] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

`make web-test`.

## Review guide

1. Where the secret goes.

## Out of scope

- The screen → [FE-067-profile-screen](FE-067-profile-screen.md).

## Notes / log
