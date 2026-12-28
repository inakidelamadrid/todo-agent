# FE-068: Create a token and copy it once

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §5.6
- **Assigned agent / harness / model:**
- **Depends on:** [FE-067-profile-screen](FE-067-profile-screen.md)
- **Can run in parallel with:** FE-069
- **Review size:** ~130 lines, 3 files plus tests, ~15 min

## Goal

I can create a token, copy it, and never see it again.

## Why this ticket exists

The one-time view is where a secret could leak in the browser, so it is reviewed alone.

## Read first

- `web/src/components/ui/dialog.tsx`, `web/src/features/profile/`.

## Design

- **Pattern:** a dialog with two steps, form then secret. The secret lives in that dialog's state only.

## Packages

None new. Copying uses the browser's clipboard.

## Details

**Step 1:** name (1–40 characters, "e.g. make.com dev"), access (one checkbox, "Add to the inbox", on), and expiry (30, **90** or 365 days, with the resulting date).

**Step 2:** the token in a read-only field, **Copy**, and "Copy it now. You won't see it again."

- Copy changes to "Copied" and is announced to screen readers. If copying fails, select the text and say so.
- Closing before copying asks once: "You haven't copied it. Close anyway?" This is our own dialog, never the browser's.
- Closing clears the secret from memory. The list then shows the new token.
- With 3 active tokens the button is disabled, with "Revoke one to create another."
- **The secret never goes** into the store, `localStorage`, the URL, a toast or the console.

## Steps

1. The form.
2. The one-time view.
3. The limit.

## Tests

- `the name is trimmed and limited to 40 characters`
- `the store never holds the secret`
- `closing without copying asks first`
- `the limit disables the button`
- `a 409 shows the limit message`

## Acceptance criteria

- [ ] After closing, the token can't be found in the page, the store or browser storage
- [ ] The whole flow works with the keyboard
- [ ] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [ ] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

Create a token, copy it, close, and search for it in the browser's storage. Then create until the limit.

## Review guide

1. Follow the secret from the client to the dialog. Does it stop there?

## Out of scope

- Revoke → [FE-069-revoke-token](FE-069-revoke-token.md).

## Notes / log
