# FE-074: Wake the API before every request

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.4
- **Assigned agent / harness / model:**
- **Depends on:** [FE-072-reject-non-json-answers](FE-072-reject-non-json-answers.md), [FE-073-build-api-wake-gate](FE-073-build-api-wake-gate.md)
- **Can run in parallel with:** [FE-075-design-waking-notice](FE-075-design-waking-notice.md)
- **Review size:** ~50 lines, 9 files (7 with one or two lines each), ~12 min

## Goal

Every API call waits until the API is awake, and only then gets a session token and sends the request, once.

## Why this ticket exists

[FE-073-build-api-wake-gate](FE-073-build-api-wake-gate.md) built the gate; this connects it. It touches more files than usual because seven places build a client. The changes are the same small edit, and connecting only some of them would leave screens that still fail.

## Read first

- `web/src/lib/api.ts`: `createRequest`.
- `web/src/features/auth/authFailure.ts`: a `401` signs me out.
- **Why the order matters:** a Clerk token lasts about a minute, and so does waking up. A token fetched first could expire during the wait. The API would answer `401`, and the app would sign me out.

## Design

- **Pattern:** dependency injection. `createRequest` receives the gate, so tests that don't pass one work as before.
- **Data flow:** `request()` → `gate.ensureAwake()` → `getToken()` → `fetch` → `gate.noteAnswer()` → parse.

## Packages

None new.

## Details

- **`web/src/lib/api.ts`** (changed): a fifth, optional parameter `gate?: Pick<WakeGate, 'ensureAwake' | 'noteAnswer'>`.
  - Await `ensureAwake()` first. If it rejects, pass its `ApiError` on and send nothing.
  - Call `noteAnswer()` for a `204` or any answer with a JSON body, also when it is an error such as `404`. A Netlify or Render page doesn't count.
  - **Never send a request twice**, whatever happens to it.
- **`web/src/lib/apiGate.ts`** (new): the one real gate, `apiGate`. Its `ping` fetches `/api/ping` with `cache: 'no-store'`, no credentials and `AbortSignal.timeout(30_000)`, then uses `isPong`.
- **The seven callers** (changed): `bills`, `tasks`, `inbox`, `now` and `focus` in `features/*/api/client.ts`, `features/playground/request.ts` and `features/auth/useSessionStore.ts`.
  - Each factory gets a last, optional `gate` parameter with **no default**. Only the instance the app uses (`billsApi`, `tasksApi`, …) passes `apiGate`. Existing tests must not start pinging.

## Tests

In `web/src/lib/api.test.ts`:

- the order is gate, token, fetch
- the gate rejects → that error, no token asked for, nothing sent
- without a gate → same calls as today
- a JSON `404` counts as an answer; an HTML `502` doesn't
- a `POST` that fails is sent exactly once

In `web/src/lib/apiGate.test.ts` (new): the ping sends no `Authorization` header, and an HTML answer isn't a pong.

## Acceptance criteria

- [x] The tests above pass, and the existing client tests are unchanged
- [x] `git grep -n "createRequest(" -- web/src` shows that every caller outside the tests can receive the gate
- [ ] With the local API running, the app makes one `/api/ping` on load and then works as before
- [x] No request is ever repeated automatically
- [x] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [x] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [x] The diff stays within the review size above, or the ticket was split

## How to verify by hand

1. Stop the local API and run `make web-dev`. Sign in: the screens stay in their loading state.
2. Start it with `make api-dev`. Within a few seconds the data appears, without reloading.

## Review guide

1. `api.ts`: is the token fetched after the wait? Is there any path that sends twice?
2. `apiGate.ts`: one instance for the whole app?
3. The seven callers: the same edit each time.

Should *not* be in the diff: anything visible, or a changed error message.

## Out of scope

- Telling me what is happening → [FE-076-show-waking-notice](FE-076-show-waking-notice.md).
- What to say when a write times out → [FE-077-warn-entry-may-be-saved](FE-077-warn-entry-may-be-saved.md).

## Notes / log

- 2026-12-30: connected in all seven clients. `features/playground/api.ts` also changed (two lines), because the playground instance the app uses is created there.
- 2026-12-30: a temporary test with a fake `fetch` started all seven clients at once: they shared one wake-up, and each request was sent once. Not checked against a running API or in a browser.
- 2026-12-31: Reviewed in the sweep up to a06557e (PR #142). Its hand or live checks were not verified: the hourly/scheduled runs (BE-133), the curl -i answer (BE-161), check 10 skipped on Nacho's decision in the ticket log (BE-162), the real-key hand check kept for BE-168 (BE-163, BE-165), and BE-167's guide read on the docs alone.
