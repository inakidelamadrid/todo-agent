# FE-073: Build the gate that wakes the API

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.4
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** [FE-072-reject-non-json-answers](FE-072-reject-non-json-answers.md), [FE-075-design-waking-notice](FE-075-design-waking-notice.md)
- **Review size:** ~100 lines, 1 file, ~15 min

## Goal

A tested function, `ensureAwake()`, that returns at once when the API answered recently, and otherwise repeats `/ping` until it does. Nothing uses it yet.

## Why this ticket exists

The free API sleeps after 15 minutes and takes about a minute to wake, but Netlify stops waiting after 26 seconds. This is the one piece with real logic, so it is built and reviewed alone.

## Read first

- `web/src/features/auth/useSessionStore.ts`: a factory with injected dependencies, the shape to follow.
- `web/src/lib/api.ts`: `ApiError`.

## Design

- **Pattern:** state machine (`awake`, `waking`, `gave-up`), with ports for the clock, the pause and the ping, so tests take no real time.
- **Data flow:** `ensureAwake` → `needsWake` → no: return; yes: join the wake-up that is running, or start one → ping, pause, repeat → `awake` or `gave-up`.

## Packages

None. The loop is about 20 lines and must be shared between callers; a retry package would not save any of that.

## Details

**`web/src/lib/wakeGate.ts`** (new):

| Constant | Value | Why |
|---|---|---|
| `FRESH_MS` | 10 minutes | Safely under the 15 minutes before the API sleeps |
| `GIVE_UP_MS` | 3 minutes | The same limit as the hourly check |
| `PAUSE_MS` | 3 seconds | Between pings |

```ts
export type WakePhase = 'awake' | 'waking' | 'gave-up'

export interface WakeDeps {
  readonly ping: () => Promise<boolean>   // true only for {"ping":"pong"}; false or a rejection means not yet
  readonly now: () => number
  readonly pause: (ms: number) => Promise<void>
}

export interface WakeGate {
  readonly ensureAwake: () => Promise<void>  // rejects with ApiError(0) after GIVE_UP_MS
  readonly noteAnswer: () => void            // the API just answered something
  readonly phase: () => WakePhase
  readonly subscribe: (onChange: () => void) => () => void
}

export const needsWake = (lastAnswerAt: number | null, now: number): boolean   // pure
export const isPong = (body: unknown): boolean                                // pure
export const createWakeGate = (deps: WakeDeps): WakeGate
```

- **One wake-up at a time.** Callers that arrive during it share the same promise.
- The first page load has no last answer, so it always pings once. An awake API answers at once.
- The phase becomes `waking` when the first ping starts. Hiding a short wait is the notice's job ([FE-076-show-waking-notice](FE-076-show-waking-notice.md)).
- After giving up, it rejects every waiting caller with `ApiError(0, 'The server didn’t wake up. Nothing was sent.')`. The next `ensureAwake` starts again from zero.
- `noteAnswer` only records the time. It doesn't end a wake-up that is running.
- `subscribe` and `phase` match what React's `useSyncExternalStore` expects.
- The gate stores nothing in the browser.

## Tests

`web/src/lib/wakeGate.test.ts` (new), with a fake clock:

- a recent answer → no ping
- no answer yet, or one more than 10 minutes ago → pings
- wakes on the third ping: two failures, then a pong
- a ping that rejects counts as "not yet"
- five callers at once → one wake-up, and all five continue
- gives up after 3 minutes: rejects with status `0`, and the phase is `gave-up`
- after giving up, a new call tries again and can succeed
- subscribers hear each change once, and none after unsubscribing
- `isPong` refuses `null`, a string, `{}` and `{"ping":"other"}`

## Acceptance criteria

- [x] The nine cases above are tested, and none waits in real time
- [x] The loop always ends
- [ ] Nothing else in the app imports it yet
- [x] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [x] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [x] The diff stays within the review size above, or the ticket was split

## Review guide

1. `needsWake` and `isPong`: the rules, in a few lines.
2. The loop: does it stop in every case? Is the shared promise cleared after success and after failure?

Should *not* be in the diff: `fetch`, React, or changes to `api.ts`.

## Out of scope

- Using it → [FE-074-wake-api-before-requests](FE-074-wake-api-before-requests.md).
- The message on screen → [FE-075-design-waking-notice](FE-075-design-waking-notice.md).

## Notes / log

- 2026-12-30: `web/src/lib/wakeGate.ts` written (87 lines). Built on the FE-074 branch, so the app already imports it there.
- 2026-12-30: the 3 minutes are checked before each ping, so a last ping that hangs can add up to its own 30-second timeout.
- 2026-12-31: Reviewed in the sweep up to a06557e (PR #142). Its hand or live checks were not verified: the hourly/scheduled runs (BE-133), the curl -i answer (BE-161), check 10 skipped on Nacho's decision in the ticket log (BE-162), the real-key hand check kept for BE-168 (BE-163, BE-165), and BE-167's guide read on the docs alone.
