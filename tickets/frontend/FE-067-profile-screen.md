# FE-067: The Profile screen

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §5.6
- **Assigned agent / harness / model:**
- **Depends on:** [FE-066-access-token-client](FE-066-access-token-client.md)
- **Can run in parallel with:** FE-070, FE-071
- **Review size:** ~140 lines, 4 files plus tests, ~12 min

## Goal

`#profile` shows my account, sign out, and my access tokens.

## Why this ticket exists

It is the home for creating and revoking tokens. Shown first with the list only, so each action gets its own review.

## Read first

- `web/src/features/auth/AccountControl.tsx`, `web/src/screens.tsx`, `DESIGN.md`.

## Design

- **Pattern:** a presentational `TokenList` with one connected screen and a small store with an injectable client.

## Packages

None new.

## Details

- `screens.tsx`: `profile`, "Profile", the `CircleUserRound` icon, after "What now?".
- **Account panel:** name and email from Clerk, and Sign out. Share the sign-out code with `AccountControl`, which stays in the navigation.
- **Access tokens panel:** one sentence on what they are for, "2 of 3 used", and the list.
- **Row:** name, `tda_…x7Qa`, what it may do ("Add to the inbox"), last used ("Never used", "Today") and its expiry.

| State | What it shows |
|---|---|
| Loading | Skeleton rows |
| None | "No tokens yet. Create one to let another service add to your inbox." |
| Expiring | The expiry in the due-soon colour, with an icon |
| Expired | "Expired" in muted text. Never red |
| Error | The message and **Try again** |

## Steps

1. The store and tests.
2. The list with its states.
3. The screen.

## Tests

- `the counter ignores expired tokens`
- `a failed load offers a retry`

## Acceptance criteria

- [ ] Every state in the table is reachable
- [ ] Colour is never the only sign of a state
- [ ] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [ ] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

Open `#profile` with no tokens, in light and dark and at phone width.

## Review guide

1. Sign-out code is shared, not copied.

## Out of scope

- Create → [FE-068-create-and-copy-token](FE-068-create-and-copy-token.md). Revoke → [FE-069-revoke-token](FE-069-revoke-token.md).

## Notes / log
