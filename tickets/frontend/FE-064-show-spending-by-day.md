# FE-064: Spending by day

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.7
- **Assigned agent / harness / model:**
- **Depends on:** [BE-140-expense-summary-route](../backend/BE-140-expense-summary-route.md), [FE-057-expenses-list-screen](FE-057-expenses-list-screen.md), [FE-063-add-recharts-bar-chart](FE-063-add-recharts-bar-chart.md)
- **Can run in parallel with:** FE-058 to FE-062
- **PR target:** `feat/expenses-frontend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~100 lines, 5 files plus tests, ~12 min

## Goal

The Expenses screen shows one bar per day for the chosen week or month.

## Why this ticket exists

It is the first graph with real numbers, and it sets how graphs load beside the list.

## Read first

- `web/src/components/chart/BarChart.tsx` and `web/src/features/expenses/store/useExpensesStore.ts`.
- The design: [dark](../../Epics/assets/EPIC-002-design/dashboard-dark.png) and [phone](../../Epics/assets/EPIC-002-design/dashboard-phone.png), the panel "MXN by day".

## Design

- **Data flow:** the period and filters → `GET /expenses/summary` → `toDayBars` (pure) → `BarChart`.

## Packages

None new.

## Details

- `api/client.ts`: `getSummary({ from, to, bucket, currency, category?, paymentType? })`.
- `model/graphs.ts` (new, pure): `toDayBars(summary)` and `describeDays(summary)`, which writes the text version, such as "MXN 1,240.00 this week. Highest: Thursday, MXN 450.00."
- `components/SpendingByDay.tsx` (new): a full-width panel between the totals and the list, titled "MXN by day" (or USD). The summary sits at the right of the title, and below it on phones. The plot is about 210px tall, with the value scale on the left. All bars use `--chart-1`, and only the highest carries its value. Today's label is in full ink.
- The store loads the summary with the list, and with the same filters. The two succeed or fail separately: if the graph fails, its panel offers **Try again** and the list still works.
- Selecting a day scrolls to that day in the list and highlights it briefly, without smooth scrolling under reduced motion.
- Reload the summary after an expense is added, changed or deleted. While a delete waits in its toast, subtract it, so that the graph and the total agree.
- Days that haven't come yet show no bar.

## Steps

1. The client and the pure functions.
2. The panel.
3. The store wiring.

## Tests

- `a week always has seven bars, Monday first`
- `the bars add up to the total`
- `the description names the highest day`
- `an empty week says so`
- `a failed summary leaves the list usable`

## Acceptance criteria

- [ ] The bars add up to the total shown on the screen
- [ ] Changing a filter changes the graph and the list together
- [ ] Loading, empty and error states exist
- [ ] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [ ] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

Compare one day's bar with that day's total in the list. Filter by Cash and compare again.

## Review guide

1. `graphs.ts`: no sums that the API already gives.
2. The store: one place builds the filters for both calls.

## Out of scope

- The other two graphs → [FE-065-show-trend-and-categories](FE-065-show-trend-and-categories.md).

## Notes / log
