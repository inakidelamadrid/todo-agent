# FE-078: Group the navigation and add a phone menu

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-002: Expenses](../../../Epics/EPIC-002-expense-tracking-telegram.md) §5.6
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** FE-056, FE-063, FE-071
- **PR target:** `feat/expenses-frontend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~150 lines, 6 files plus tests, ~15 min

## Goal

The navigation is grouped into Money, Plan and Other, and on a phone every screen can always be found.

## Why this ticket exists

Expenses adds a sixth item. Below 768px the strip of icons scrolls sideways, and an item past the edge is easy to miss. Measured on 2027-01-01 with the real `AppShell` and a stand-in for the sign-out button:

| Width | Screens | Room | Needed | Cut off |
|---|---|---|---|---|
| 390px | today's 5, admin | 246px | 236px | nothing |
| 390px | with Expenses, admin | 246px | 284px | Playground, fully |
| 430px | today's 4, not admin | 185px | 188px | What now?, partly |
| 430px | with Expenses, not admin | 185px | 236px | What now? fully, Tasks partly |
| 320px | with Expenses, admin | 176px | 284px | What now? and Playground fully, Tasks partly |

A wider phone can be worse, because the product name appears from 420px and takes the room.

## Read first

- `web/src/components/AppShell.tsx`, `web/src/lib/screen.ts` and `web/src/screens.tsx`.
- `web/src/features/auth/AccountControl.tsx` and `web/src/components/ui/sheet.tsx` (Base UI dialog: focus, Esc and scroll lock).
- `DESIGN.md`: Navigation.
- The design: [rail](../../../Epics/assets/EPIC-002-design/nav-rail.png), [phone strip at 320px](../../../Epics/assets/EPIC-002-design/nav-phone-320.png) and [phone menu](../../../Epics/assets/EPIC-002-design/nav-phone-menu.png). They also show Expenses, which FE-057 adds.

## Design

- **Pattern:** one list of screens, two views. The strip is a shortcut and the menu is the complete list. Both read the same groups, so they can't disagree.
- **Data flow:** `screens` → `visibleNav` → `groupNav` (pure) → rail, strip and menu.

## Packages

None new.

## Details

**Model** (`lib/screen.ts`)

- `ScreenDef` gets a **required** `group: 'money' | 'plan' | 'other'`, so a screen without one doesn't compile.
- `groupNav(items)`: groups in the order Money, Plan, Other. An empty group is left out, so people who aren't admins see no "Other" heading.

| Group | Screens |
|---|---|
| Money | Bills, later Expenses ([FE-057-expenses-list-screen](../../frontend/FE-057-expenses-list-screen.md)) |
| Plan | Inbox, Tasks, What now? |
| Other | Playground (admin only) |

**Rail, 768px and up:** a small `label-caps` heading above each group. Items look as they do now.

**Phone, below 768px**

- The order is brand mark, strip, **Menu** button. The button is 44px, sits outside the scroller with `shrink-0`, and is never covered or pushed off.
- The strip keeps its edge fade and still scrolls the current item into view. It shows icons only up to 768px, and the product name is for screen readers only below 768px.
- The menu opens under the top bar and lists every visible screen with icon, label and group heading, in 44px rows. The current one is marked with `aria-current="page"`.
- The account name and **Sign out** move from the top bar into the bottom of the menu.
- Choosing a screen closes it, also when that screen is already open. So do Esc, a tap outside and Back. Focus returns to the button.
- If the menu is taller than the screen, it scrolls inside itself, above the safe area.

**States to handle**

| State | What must happen |
|---|---|
| `/me` hasn't answered yet | No Playground and no "Other" heading |
| The admin role arrives while the menu is open | Playground appears, and nothing closes |
| The window grows past 768px with the menu open | The menu closes, and the page scrolls again |
| The phone is turned sideways | The menu still reaches its last row |
| Opened at `#playground` | The strip scrolls to it, and the menu marks it |

Update `DESIGN.md`, Navigation, in the same pull request.

## Steps

1. `group`, `groupNav` and tests.
2. Headings in the rail.
3. The menu and its button; move the account.

## Tests

- `groups keep their order and the order of their screens`
- `an empty group is left out`
- `every visible screen is in exactly one group`
- `the menu lists every item that visibleNav returns, for admins and others`
- `the menu button is outside the scroller`

## Acceptance criteria

- [ ] At 320, 360, 390, 430 and 767px, as admin and not, the Menu button is fully visible and the menu lists every screen
- [ ] The rail, the strip and the menu match the pictures
- [ ] Adding a screen without a group fails the build
- [ ] The menu works with the keyboard, and focus returns to its button
- [ ] Sign out works from the menu on phones and from the rail on desktop
- [ ] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [ ] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

1. At 320px, open every screen from the menu.
2. Open `#playground` as admin: the strip scrolls to it, and the menu marks it.
3. Open the menu and widen the window past 768px.

## Review guide

1. `groupNav`: can a screen get lost?
2. `AppShell.tsx`: is the button outside the scroller?

Should *not* be in the diff: the Expenses screen.

## Out of scope

- The Expenses entry → [FE-057-expenses-list-screen](../../frontend/FE-057-expenses-list-screen.md).
- The Visor logo → [FE-055-visor-logo](../../frontend/FE-055-visor-logo.md).

## Notes / log

- 2027-01-01: Nacho chose the grouped navigation and asked that no item can go missing on phones.
- 2027-01-01: Reviewed in the sweep up to 501f4a3 (in `main` through PR #159). Checked by code and tests only; the boxes that need a browser were not checked.
