# FE-070: Remove the playground's Updates and Explain tabs

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-015: Telegram capture and access tokens](../../Epics/EPIC-015-telegram-capture-make-com.md) §4
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** every other ticket
- **Review size:** ~15 lines changed, ~350 deleted, ~8 min

## Goal

The playground shows only what still works: Templates and Test message.

## Why this ticket exists

The API will stop receiving Telegram messages, so there are no updates to list and no route to explain. The Updates tab shows sample data today, and Explain says "Coming soon".

## Read first

- `web/src/features/playground/PlaygroundShell.tsx` and `PlaygroundScreen.tsx`.

## Packages

None new.

## Details

- `PlaygroundShell.tsx`: `TabId` is `'templates' | 'test-message'`, the default tab is `templates`, and the skeleton has two tabs. Remove `ComingSoon` if nothing uses it.
- `PlaygroundScreen.tsx`: remove the update log, its filters and `now`.
- Delete `components/UpdateLogPanel.tsx`, `updateLog.ts`, its test, and the sample updates in `fixtures.ts`. Delete a whole file only if nothing else imports it.
- Remove the types and client functions that only the log used.
- `runbooks/telegram-playground.md`: remove both tabs.

## Tests

- The remaining playground tests pass.

## Acceptance criteria

- [ ] Two tabs, with Templates open first
- [ ] `git grep -nE "UpdateLog|sampleUpdates" -- web/src` finds nothing
- [ ] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [ ] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

Open `#playground` as an admin, preview a template and send a test message.

## Review guide

1. Only deletions, apart from the default tab.

## Out of scope

- The API side → [BE-158-remove-telegram-webhook-code](../backend/BE-158-remove-telegram-webhook-code.md).

## Notes / log
