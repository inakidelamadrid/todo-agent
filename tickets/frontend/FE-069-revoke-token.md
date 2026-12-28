# FE-069: Revoke a token

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §5.6
- **Assigned agent / harness / model:**
- **Depends on:** [FE-067-profile-screen](FE-067-profile-screen.md)
- **Can run in parallel with:** FE-068
- **Review size:** ~50 lines, 2 files plus tests, ~6 min

## Goal

A token can be revoked from its row, after confirming.

## Why this ticket exists

It's the answer to "I think it leaked", so it must be quick and clear.

## Read first

- `web/src/components/ui/alert-dialog.tsx`.

## Packages

None new.

## Details

- **Revoke** on each row, also on expired ones.
- The question: "Revoke make.com dev? Anything using it stops working right away. You can't undo this." with **Cancel** (focused) and **Revoke**.
- Wait for the API before removing the row. This one isn't optimistic: showing a token as revoked when it isn't would be dangerous.
- Failure: the row stays, with "Couldn't revoke it. It still works. Try again."

## Tests

- `the row stays until the API agrees`
- `a failure says the token still works`
- `revoking frees a place under the limit`

## Acceptance criteria

- [ ] A token never looks revoked when it isn't
- [ ] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [ ] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

Revoke a token, then use it with `curl`: `401`.

## Review guide

1. The order: API first, screen second.

## Out of scope

- Renaming tokens.

## Notes / log
