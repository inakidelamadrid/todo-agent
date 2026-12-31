# BUG-007: On phones, the Playground menu item covers the Quick add button

- **Status:** done
- **Priority:** 5 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-003: Brain-dump inbox + "What now?"](../../../Epics/EPIC-003-brain-dump-inbox-what-now.md)
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Bug report:** [BUG-007 in Mantis](https://docs.google.com/document/d/1Hqv56yaWKDbA04DB1PKm4Y_BWdQm3Ubnm5twk8CdUKM/edit)
- **Public endpoint?** no
- **Review size:** ~80 lines, 5 files, ~12 min

## What is wrong

At 375 px, an admin's top bar needs more room than it has. The menu (`min-w-0 flex-1` in `web/src/components/AppShell.tsx`) gets 163 px, but five items of 44 px need 236 px. They spill out, and Playground lands on top of about 39 of Quick add's 44 px. The items are `relative`, so they are drawn above the button and take its taps. A phone has no `/` key to use instead. On narrower phones, four items are enough.

Found by reading the code; the calculated positions match Nacho's screenshot. Not reproduced in a browser.

## Goal

On phones, every menu item can be reached by scrolling the menu sideways, and Quick add is a button floating at the bottom centre, with the page scrolling behind it. Desktop doesn't change.

Decided by Nacho on 2026-12-31: the floating button is for phones only (below 768 px, where the rail becomes a top bar).

## Details

1. **Menu** (`AppShell.tsx`): below `md`, scroll sideways inside its own box, with items that don't shrink. Hide the scrollbar, fade the edge when there is more, and bring the current item into view. Scrolling clips what is outside the box, so check that the focus ring still shows. Moving Quick add out isn't enough: at 320 px the items would still reach Sign out.
2. **Quick add** (`QuickAddContainer.tsx`): below `md`, `fixed` at the bottom centre, at least 44 px, with the safe-area inset. That inset needs `viewport-fit=cover` in `web/index.html`; if you add it, check the top bar too. Keep it below dialogs and sheets (`z-50`). Render the container once, because it also registers the `/` shortcut.
3. **Page:** bottom padding on `<main>` below `md`, so the last row can scroll clear of the button.
4. **Messages** (`App.tsx`): the Toaster is also `bottom-center`; lift it above the button on phones.
5. **Netlify badge:** the deployed site shows "Powered by Netlify" at the bottom right, which would overlap a centred button at 375 px. It isn't in this repository. Hypothesis: Netlify adds it, so look for a setting first. If it can't be turned off, tell Nacho before moving the button.
6. **Look** (`DESIGN.md`): The One Scarlet Rule keeps the filled scarlet button for the page header, and Bills already has one. Recommended: a midnight button with a hairline and `shadow-md`, the plus icon and the "Quick add" label. Add it to `DESIGN.md` under Navigation and Shadow Vocabulary.

## Acceptance criteria

- [ ] With five menu items, nothing in the top bar overlaps at 320 and 375 px
- [ ] The menu scrolls sideways, and the current item is in view after a reload
- [ ] On phones, Quick add floats at the bottom centre, the page scrolls behind it, and the last row can be reached
- [ ] Messages and the Netlify badge don't cover the button; dialogs and sheets open above it
- [ ] On desktop, Quick add stays in the rail, and `/` opens it once
- [x] A test that the menu scrolls instead of spilling, on the rendered markup (fails today)
- [x] `DESIGN.md` describes the floating button
- [x] Tests pass (`make web-test`) and the build passes (`make web-build`)

## How to verify by hand

`make api-dev db=test` and `make web-dev`, signed in as an admin:

1. At 375 and 320 px: nothing overlaps; scroll the menu to Playground, open it and reload.
2. Tap Quick add, save a thought: the message doesn't cover the button.
3. On Bills, Inbox and Tasks, scroll to the end and tap the last row.
4. At 1280 px: Quick add is in the rail, and `/` opens it.
5. After the deploy, check the Netlify badge at 375 px.

## Notes / log

- 2026-12-31: reported by Nacho with a phone-width screenshot of the Netlify site.
- 2026-12-31: fixed in PR #139, merged into `main` (`e62b883`).
- 2026-12-31: Nacho confirmed it is done: the new button was checked by hand, and the Netlify badge is hidden after a settings change in the Netlify dashboard. On `e62b883`, `make web-test` (301 passed) and `make web-build` pass. The agent closing the ticket didn't use a browser; the unticked criteria weren't confirmed one by one.
- 2026-12-31: Closed with bug-kill (fix: PR #139).
