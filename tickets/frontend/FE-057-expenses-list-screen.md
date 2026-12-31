# FE-057: The Expenses screen and its list

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.6
- **Assigned agent / harness / model:**
- **Depends on:** [FE-056-expense-types-and-client](FE-056-expense-types-and-client.md)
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

## Design

- **Pattern:** presentational components fed by one connected screen; a Zustand store built by a factory with an injectable client.
- **Data flow:** period or filter changes → `load()` → client → list.

## Packages

None new.

## Details

**Store** (`store/useExpensesStore.ts`): `period`, `currency`, `category`, `paymentType`, `items`, `status`, `error`. Changing any control reloads. An answer for an earlier choice is ignored if a newer request has started.

**Screen** (`ExpensesScreen.tsx`), added to `screens.tsx` after Bills with the `Wallet` icon and the label "Expenses":

- Header: the formatted period as the page title and "12 expenses" below it.
- Controls: Week / Month, previous, next, "This week" or "This month", MXN / USD, category and payment type. They wrap at phone width.
- Total for the period in the Headline style.

**List** (`components/ExpenseList.tsx`, presentational): one group per day, newest first, with the day's total. Each row shows the description, category, payment type and amount. A bill's expense also shows a small "Bill" label.

| State | What it shows |
|---|---|
| Loading | Skeleton rows. When changing period, keep the old rows at 60% opacity |
| Nothing in the period | "Nothing spent this week." |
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

- Add and edit → [FE-058-add-and-edit-expense](FE-058-add-and-edit-expense.md). Delete → [FE-059-delete-expense-with-undo](FE-059-delete-expense-with-undo.md). Graphs → [FE-064-show-spending-by-day](FE-064-show-spending-by-day.md).

## Notes / log
