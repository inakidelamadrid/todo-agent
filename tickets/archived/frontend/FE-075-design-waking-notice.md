# FE-075: Design the waking notice

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-016: Deploy the frontend to Netlify](../../../Epics/EPIC-016-deploy-frontend-netlify.md) §5.4
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** [FE-072-reject-non-json-answers](FE-072-reject-non-json-answers.md), [FE-073-build-api-wake-gate](FE-073-build-api-wake-gate.md), [FE-074-wake-api-before-requests](FE-074-wake-api-before-requests.md)
- **Review size:** ~80 lines, 2 files, ~12 min

## Goal

A small notice that says the server is waking up, and what to do if it doesn't, drawn from its props only.

## Why this ticket exists

A minute of silence looks broken. The look and the words are reviewed here, before anything is connected.

## Read first

- `DESIGN.md`: The Flat Plate Rule, The One Scarlet Rule, Status tags, Motion.
- `web/src/features/bills/components/LoadStates.tsx`: the tone of the existing error states.
- `web/src/lib/screen.ts`: `devOnly` screens.

## Design

- **Pattern:** presentational component. Props in, no store, no timers.

## Packages

None new. Icons from `lucide-react`, the button from shadcn/ui.

## Details

**`web/src/components/WakingNotice.tsx`** (new):

```ts
export interface WakingNoticeProps {
  readonly phase: 'waking' | 'gave-up'
  readonly onRetry: () => void
}
```

| Phase | Title | Detail | Action |
|---|---|---|---|
| `waking` | Waking the server | It rests when nobody is using it. This takes about a minute. | none |
| `gave-up` | The server didn’t wake up | Nothing you just did was sent. | **Try again**, outlined |

- **Place:** fixed at the top centre, above everything, also above an open dialog. 16px from the edges on a phone, at most `28rem` wide. It covers no navigation on a phone.
- **Look:** it floats, so it uses the popover tokens: `bg-popover`, a 1px ring, `shadow-md`, radius 11.2px. Title in Barlow 600, detail in muted ink. No scarlet fill and no line ink.
- **Icons:** a moon while waking, with a slow fade that stops under reduced motion; a warning triangle in the overdue colour after giving up.
- **Entering and leaving:** a 200ms fade.
- **Accessibility:** `role="status"` while waking and `role="alert"` after giving up. It never takes the focus. The button shows the usual focus ring and is at least 44px tall on a phone.
- No countdown and no progress bar: we don't know how long it will take.

**`web/src/screens.tsx`** (changed): a `devOnly` screen, `waking-notice`, that shows both phases. [FE-076-show-waking-notice](FE-076-show-waking-notice.md) removes it.

## Tests

`web/src/components/WakingNotice.test.tsx` (new), with `renderToStaticMarkup` from `react-dom/server`, so no new package:

- `waking` has the title, `role="status"` and no button
- `gave-up` has the title, `role="alert"` and the button

## Acceptance criteria

- [x] Both phases match the table and read well in light and dark
- [x] It works at 320px wide
- [x] Nothing moves under reduced motion
- [x] It isn't shown anywhere except the development screen
- [x] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [x] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [x] The diff stays within the review size above, or the ticket was split

## How to verify by hand

`make web-dev`, then open `#waking-notice`. Switch the theme, narrow the window, and tab to the button.

## Review guide

1. The words: calm, short, no blame?
2. The tokens: only ones from `DESIGN.md`?

Should *not* be in the diff: a store, `fetch` or a timer.

## Out of scope

- Connecting it → [FE-076-show-waking-notice](FE-076-show-waking-notice.md).

## Notes / log

- 2026-12-30: Both phases are presentational; `#waking-notice` stacks their previews without adding preview props to the component.
- 2026-12-30: On phones the notice sits below the 68px navigation rail; from `md` it returns to 16px from the top.
- 2026-12-31: Reviewed in the sweep up to a06557e (PR #142). Its hand or live checks were not verified: the hourly/scheduled runs (BE-133), the curl -i answer (BE-161), check 10 skipped on Nacho's decision in the ticket log (BE-162), the real-key hand check kept for BE-168 (BE-163, BE-165), and BE-167's guide read on the docs alone.
