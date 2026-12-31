# FE-072: Reject answers that aren't JSON

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.4
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** [FE-073-build-api-wake-gate](FE-073-build-api-wake-gate.md), [FE-075-design-waking-notice](FE-075-design-waking-notice.md)
- **Review size:** ~15 lines, 1 file, ~5 min

## Goal

When the server answers "OK" with something that isn't JSON, the app shows an error instead of behaving as if the answer were empty.

## Why this ticket exists

While the API wakes up, Render can answer with its own loading page. `createRequest` turns a body it can't read into `null` and returns it as a success, so a screen would crash or look empty. This can already happen with `make web-prod`.

## Read first

- `web/src/lib/api.ts`: `createRequest`.
- `web/src/lib/api.test.ts`: how responses are faked.

## Design

- **Pattern:** parse, don't validate. The edge either returns real JSON or throws, so nothing further in has to check.

## Packages

None new.

## Details

**`web/src/lib/api.ts`** (changed), only for answers with `response.ok` that aren't `204`:

- If the body can't be parsed as JSON, throw `new ApiError(0, 'The server isn’t ready yet. Try again in a minute.')`.
- Status `0` already means "couldn't reach the API" to every screen, so their error states work as they are.
- A valid JSON `null` is still a success.
- Answers that aren't OK keep today's behaviour: the status is kept, and an unreadable body only means there is no `detail`.
- The error never contains the body.

## Tests

In `web/src/lib/api.test.ts`:

- a `200` with an HTML page → `ApiError` with status `0`
- a `200` with an empty body → the same
- a `200` with the JSON `null` → resolves to `null`
- a `204` → resolves to `undefined`
- a `502` with an HTML page → `ApiError` with status `502`

## Acceptance criteria

- [x] The five cases above are tested
- [x] No API client changed
- [x] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [x] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [x] The diff stays within the review size above, or the ticket was split

## How to verify by hand

The tests are enough. The real case is checked in [BE-168-launch-web-app-on-netlify](../../backend/BE-168-launch-web-app-on-netlify.md).

## Review guide

1. `api.ts`: can a success still return something that wasn't in the body?

Should *not* be in the diff: retries, or waiting for the API.

## Out of scope

- Waking the API → [FE-073-build-api-wake-gate](FE-073-build-api-wake-gate.md).

## Notes / log

- 2026-12-30: done in `web/src/lib/api.ts`, on the FE-074 branch together with FE-073.
- 2026-12-31: Reviewed in the sweep up to a06557e (PR #142). Its hand or live checks were not verified: the hourly/scheduled runs (BE-133), the curl -i answer (BE-161), check 10 skipped on Nacho's decision in the ticket log (BE-162), the real-key hand check kept for BE-168 (BE-163, BE-165), and BE-167's guide read on the docs alone.
