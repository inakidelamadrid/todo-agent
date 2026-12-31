# FE-076: Show the waking notice in the app

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.4
- **Assigned agent / harness / model:**
- **Depends on:** [FE-074-wake-api-before-requests](FE-074-wake-api-before-requests.md), [FE-075-design-waking-notice](FE-075-design-waking-notice.md)
- **Can run in parallel with:** [FE-077-warn-entry-may-be-saved](FE-077-warn-entry-may-be-saved.md)
- **Review size:** ~70 lines, 5 files, ~12 min

## Goal

When the API is asleep I see the notice, and **Try again** wakes it and loads what failed, without losing what I typed.

## Why this ticket exists

The gate works silently after [FE-074-wake-api-before-requests](FE-074-wake-api-before-requests.md), and the notice exists after [FE-075-design-waking-notice](FE-075-design-waking-notice.md). This joins them.

## Read first

- `web/src/lib/screen.ts`: `useSyncExternalStore` in use.
- `web/src/App.tsx`: where the notice goes, next to `Toaster`.
- The `load` functions in the session, bills, tasks and inbox stores.

## Design

- **Pattern:** observer. The notice listens to the gate; the gate doesn't know about it.
- **Data flow:** `apiGate.phase()` → `useWakeNotice` → `WakingNotice`. **Try again** → `ensureAwake()` → `reloadFailed()`.

## Packages

None new.

## Details

- **`web/src/lib/useWakeNotice.ts`** (new): returns `'waking' | 'gave-up' | null`.
  - `waking` appears only after **1.5 seconds**, so an awake API never flashes it.
  - `gave-up` appears at once, and stays until the next attempt.
  - The rule is a pure function, `noticeFor(phase, waitedMs)`. The hook only adds the timer and clears it.
- **`web/src/features/wake/reloadFailed.ts`** (new): loads again **only what is in its error state**.
  - Session: `load()`. Bills: `loadBills()`, and `loadMonth(month, { force: true })` for each month in `error`. Tasks and inbox: `load()`.
  - It doesn't touch what loaded fine, or the text in an open form.
- **`web/src/features/wake/WakingNoticeContainer.tsx`** (new): connects both. If waking fails again, the notice stays and nothing else happens.
- **`web/src/App.tsx`** (changed): render it once, outside `AuthGate`, so it also shows while the session loads.
- **`web/src/screens.tsx`** (changed): remove the `waking-notice` development screen.

What now?, Focus and the playground keep their own retry buttons. They act on a click, so there is nothing to reload for them.

## Tests

- `noticeFor`: `waking` at 1.4 s → nothing; at 1.6 s → `waking`; `gave-up` at 0 s → `gave-up`; `awake` → nothing
- `reloadFailed`: reloads a store in `error`, and leaves one that is `ready` or `idle`
- `reloadFailed`: one failing store doesn't stop the others

## Acceptance criteria

- [ ] With the API running, loading the app never shows the notice
- [ ] With the API stopped, it appears after about 1.5 seconds and disappears when the API starts
- [ ] After giving up, **Try again** with the API running loads the failed screen
- [ ] Text in Quick add survives all of it
- [x] The development screen is gone
- [x] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [x] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [x] The diff stays within the review size above, or the ticket was split

## How to verify by hand

1. Stop the API, run `make web-dev` and sign in → the notice appears. Start the API → it goes, and the data appears.
2. Stop the API again and wait 3 minutes on a fresh load → **The server didn’t wake up**. Start the API, press **Try again** → the screen loads.

## Review guide

1. `noticeFor`: the whole rule in one place?
2. `reloadFailed`: could it reload something I am editing?
3. The timer: is it always cleared?

Should *not* be in the diff: changes to the gate, or `window.location.reload()`.

## Out of scope

- Messages about entries that may be saved → [FE-077-warn-entry-may-be-saved](FE-077-warn-entry-may-be-saved.md).

## Notes / log

- 2026-12-30: `noticeFor` owns the delay rule; phase-keyed hook state prevents one attempt's timer from showing a later attempt immediately.
- 2026-12-30: `reloadFailed` reloads only error snapshots and uses `Promise.allSettled`, so failures stay isolated and open form state is untouched.
- 2026-12-30: The four live API/browser acceptance checks above remain unchecked; automated tests, build and lint pass.
- 2026-12-31: Reviewed in the sweep up to a06557e (PR #142). Its hand or live checks were not verified: the hourly/scheduled runs (BE-133), the curl -i answer (BE-161), check 10 skipped on Nacho's decision in the ticket log (BE-162), the real-key hand check kept for BE-168 (BE-163, BE-165), and BE-167's guide read on the docs alone.
