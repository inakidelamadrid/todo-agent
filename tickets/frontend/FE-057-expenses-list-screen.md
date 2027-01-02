# FE-057: The Expenses screen and its list

- **Status:** review
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.6
- **Assigned agent / harness / model:**
- **Depends on:** [FE-056-expense-types-and-client](../archived/frontend/FE-056-expense-types-and-client.md), [FE-078-group-nav-add-phone-menu](../archived/frontend/FE-078-group-nav-add-phone-menu.md)
- **Can run in parallel with:** FE-063, FE-071
- **PR target:** `feat/expenses-frontend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~180 lines, 5 files plus tests, ~15 min. Slightly over the limit, because a list without its period controls can't be checked

## Goal

`#expenses` shows the expenses of a week or month, grouped by day, with the total per currency.

## Why this ticket exists

It is the first thing you can see of the epic. Forms and graphs attach to it.

## Read first

- `web/src/screens.tsx`: screens are declared once.
- `web/src/features/bills/components/MonthSwitcher.tsx`, `SummaryStrip.tsx` and `LoadStates.tsx`.
- `DESIGN.md`: Layout, The Aligned Figures Rule, The Signage Rule.
- The design: [notes](../../Epics/assets/EPIC-002-design/README.md), [dark](../../Epics/assets/EPIC-002-design/dashboard-dark.png), [light](../../Epics/assets/EPIC-002-design/dashboard-light.png) and [phone](../../Epics/assets/EPIC-002-design/dashboard-phone.png). This ticket builds the title, controls, totals and list. The **Add expense** button, the comparison under each total and the graphs come later, so leave them out, with no placeholder.

## Design

- **Pattern:** presentational components fed by one connected screen; a Zustand store built by a factory with an injectable client.
- **Data flow:** period or filter changes → `load()` → client → list.

## Packages

None new.

## Details

**Store** (`store/useExpensesStore.ts`): `period`, `currency`, `category`, `paymentType`, `items`, `status`, `error`. Changing any control except the currency reloads. An answer for an earlier choice is ignored if a newer request has started.

**Screen** (`ExpensesScreen.tsx`), added to `screens.tsx` after Bills with the `Wallet` icon, the label "Expenses" and the group `money`:

- Header: the formatted period as the page title, such as "January 2027" or "Jan 18 to Jan 24". Below it, "24 expenses", and for a period in progress "24 expenses · so far, to Jan 21".
- Controls, in one row: Week / Month, previous, "This week" or "This month" and next on the left; category ("All categories") and payment type ("Any payment") on the right. They wrap at phone width, where the two filters share a row. "This month" and next are disabled in the current period. **Clear filters** (ghost) appears beside the filters while one is set.
- Totals: one panel with two halves, "MXN spent" and "USD spent", each in the Headline style. Both always show. Each half is a button with `aria-pressed` that chooses the currency of the list, and the chosen one has a 3px underline in `--chart-1`. If [FE-063-add-recharts-bar-chart](FE-063-add-recharts-bar-chart.md) hasn't merged, add that token here with the values from the notes. So `items` holds both currencies, and only the category and payment type go to the API.

**List** (`components/ExpenseList.tsx`, presentational): one group per day, newest first, with the day's total. The group header has the date, the count and the day's total. Each row shows the description and note, category, payment type and amount in four columns, under the headers Expense, Category, Paid with and Amount. A missing payment type reads "Not set". Below 768px the headers hide, and the category and payment type move under the description as "Dining · Cash". Rows aren't clickable until FE-058. A bill's expense also shows a small "Bill" label.

| State | What it shows |
|---|---|
| Loading | Skeleton rows. When changing period, keep the old rows at 60% opacity |
| Nothing in the period | "Nothing spent this week.", or "Nothing spent in December 2026." for an earlier one. Below it: "Expenses you add on these days show up here." |
| Nothing with these filters | "Nothing matches these filters." and **Clear filters** |
| Error | The message and **Try again** |

Day grouping and totals are pure functions in `model/list.ts`.

## Steps

1. `model/list.ts` and the store, with tests.
2. The list with all its states.
3. The screen and the navigation entry.

## Tests

- `groups by day, newest first, and totals each day`
- `changing the period reloads`
- `a slow answer for an old period is ignored`
- `a failed load keeps the filters`

## Acceptance criteria

- [ ] The total equals the sum of the rows shown
- [ ] MXN and USD are never added together
- [ ] The screen matches the pictures at 1440px and 390px, apart from the parts that later tickets build
- [ ] Every state in the table is reachable
- [ ] Controls and rows work with the keyboard, with a visible focus ring
- [ ] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [ ] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

1. Add a few expenses in `/docs`, then open `#expenses`.
2. Switch Week and Month, go back a period, and filter by Cash.
3. Repeat at phone width, in light and dark.

## Review guide

1. The store: the "old answer" guard.
2. `screens.tsx`: one entry.
3. Amounts use `tabular`.

Should *not* be in the diff: a form, delete, graphs.

## Out of scope

- Add and edit → [FE-058-add-and-edit-expense](../archived/frontend/FE-058-add-and-edit-expense.md). Delete → [FE-059-delete-expense-with-undo](FE-059-delete-expense-with-undo.md). Graphs → [FE-064-show-spending-by-day](FE-064-show-spending-by-day.md).

## Notes / log
- 2027-01-01: Merged, but not archived: after a failed load the totals don't match the rows shown (see `reviews/2027-01-01-501f4a3.md`, finding 1).
