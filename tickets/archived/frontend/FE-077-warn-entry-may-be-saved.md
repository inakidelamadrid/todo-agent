# FE-077: Say when an entry may already be saved

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.4
- **Assigned agent / harness / model:**
- **Depends on:** [FE-074-wake-api-before-requests](FE-074-wake-api-before-requests.md)
- **Can run in parallel with:** [FE-076-show-waking-notice](FE-076-show-waking-notice.md)
- **Review size:** ~60 lines, 3 files, ~12 min

## Goal

When a dump or a new bill gets no clear answer, the app says it may have been saved and where to look, so I don't create it twice.

## Why this ticket exists

Netlify stops waiting after 26 seconds, but the API keeps working and may save the entry. Today Quick add says "Couldn’t reach your inbox … try again", which is wrong in that case and leads to duplicates.

## Read first

- `web/src/features/inbox/model/quickAdd.ts`: `quickAddError`.
- `web/src/features/bills/components/BillFormSheet.tsx`: the `catch` in `onSubmit`.
- **Three different failures:** nothing was sent (the gate gave up); the API refused it (`4xx`); nobody knows (a timeout, a lost connection, a `5xx`). Only the last needs the warning.

## Design

- **Pattern:** discriminated outcome. The error says which of the three happened, decided once where the request is made.

## Packages

None new.

## Details

- **`web/src/lib/api.ts`** (changed): `ApiError` gets a fourth constructor argument and field, `maybeSaved: boolean`, default `false`. `createRequest` sets it to `true` only when the method isn't `GET` and one of these happened after sending:
  - `fetch` failed;
  - the status is `500` or more;
  - the answer was "OK" but not JSON.
- An error from the gate keeps `false`, because nothing was sent.
- **`quickAddError`** (changed), checked first:
  - `maybeSaved` → `This may have been saved. Check your inbox before sending it again.`
  - otherwise as today.
- **`BillFormSheet.tsx`** (changed), only for a **new** bill with `maybeSaved`: the title is `The bill may have been added` and the description is `Check your bills before adding it again.`
- The text and the form stay as they are, and the send button keeps working. I decide.
- Editing a bill and marking it paid can be repeated without harm, so their messages don't change.

## Tests

- `api.test.ts`: `maybeSaved` is `true` for a `POST` with a network failure, a `504` and an HTML `200`; `false` for a `GET` with the same failures, for `401`, `404` and `422`, and when the gate gives up
- `quickAdd.test.ts`: the new message for `maybeSaved`; the old one when nothing was sent; a `422` still shows the field's message

## Acceptance criteria

- [x] The cases above are tested
- [x] After a timeout, the text I typed is still in Quick add
- [x] A dump that was never sent doesn't show the warning
- [x] A refused bill still says it wasn't added
- [x] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [x] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [x] The diff stays within the review size above, or the ticket was split

## How to verify by hand

In Quick add, type something, stop the API and send it within 10 minutes of the last answer → the new message, and the text is still there.

## Review guide

1. `api.ts`: could a failure *before* sending ever be marked `maybeSaved`?
2. Both messages: do they say what to do next?

Should *not* be in the diff: automatic retries, or a check for duplicates.

## Out of scope

- Making repeated dumps harmless on the server. It isn't ticketed.
- Tasks, focus sessions and What now?: their failures keep today's messages.

## Notes / log

- 2026-12-30: `maybeSaved` is set only for non-GET requests after `fetch` rejects, the server answers 5xx, or an OK answer isn't JSON. Gate errors happen before `fetch` and keep the default `false`.
- 2026-12-30: Only Quick add and new-bill toasts use the warning. Editing, payments and other task flows keep their existing messages.
- 2026-12-30: Not checked in a browser; the request and copy branches are covered by automated tests.
- 2026-12-31: Reviewed in the sweep up to a06557e (PR #142). Its hand or live checks were not verified: the hourly/scheduled runs (BE-133), the curl -i answer (BE-161), check 10 skipped on Nacho's decision in the ticket log (BE-162), the real-key hand check kept for BE-168 (BE-163, BE-165), and BE-167's guide read on the docs alone.
