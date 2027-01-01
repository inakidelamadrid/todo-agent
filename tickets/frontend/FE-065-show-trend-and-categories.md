# FE-065: Trend and spending by category

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.7
- **Assigned agent / harness / model:**
- **Depends on:** [FE-064-show-spending-by-day](FE-064-show-spending-by-day.md)
- **Can run in parallel with:** FE-058 to FE-062
- **PR target:** `feat/expenses-frontend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~110 lines, 5 files plus tests, ~12 min

## Goal

The screen also shows how this period compares with the ones before it, and which categories took the most.

## Why this ticket exists

These answer the two questions behind the epic: "is this normal?" and "on what?"

## Read first

- `web/src/features/expenses/model/graphs.ts` and `components/SpendingByDay.tsx`.
- The design: [dark](../../Epics/assets/EPIC-002-design/dashboard-dark.png) and [phone](../../Epics/assets/EPIC-002-design/dashboard-phone.png), the panels "Last 6 months" and "By category", and the line under each total.

## Packages

None new.

## Details

**Trend** (`components/SpendingTrend.tsx`)

- Week: the last 8 weeks (`bucket=week`). Month: the last 6 months (`bucket=month`). Both end at the period shown, which is highlighted.
- The range starts on the first day of the oldest period, so no bar is partial. A period still in progress is labelled "so far".
- Titled "Last 6 months" or "Last 8 weeks". Every bar carries its value, such as "$12.4K", so there is no scale. The period shown uses `--chart-1`, the others `--chart-rest`.
- Clicking a bar goes to that period.
- `trendRange(period)` is pure, in `model/period.ts`.

**By category** (`components/SpendingByCategory.tsx`)

- Each row is the name, the bar and the full amount. Rows are 44px tall on phones.
- Ranked rows from `byCategory`, which the current summary already has, so there is no extra request.
- The seven largest, and the rest as "Everything else".
- Clicking a category sets the filter; clicking it again clears it. "Everything else" isn't clickable.
- While a category filter is on, this graph becomes one line: "Only Transport", with **Show all**.

**Comparison** under each total: "$154.20 more than December at this point". Equal amounts read "The same as December at this point", and an empty earlier period "Nothing recorded in December". A period in progress is compared with the same number of days of the one before, a finished period with all of it, and then the line ends at the name: "$154.20 more than December". It needs one extra summary request per currency. `comparePeriods` is pure, in `model/graphs.ts`.

**Layout:** side by side on desktop, trend on the left, and stacked on phones. Both sit under the day graph and above the list.

## Steps

1. Pure functions and tests.
2. The trend and its request.
3. The categories.

## Tests

- `the trend covers 8 full weeks ending at this one`
- `the 6-month trend crosses new year`
- `categories after the seventh are grouped, and the total is unchanged`
- `clicking a category twice clears the filter`
- `a period in progress is compared with the same days of the one before`

## Acceptance criteria

- [ ] The highlighted bar equals the period's total
- [ ] Category rows add up to the period's total
- [ ] Both graphs have loading, empty and error states
- [ ] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [ ] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

Click last month's bar: the whole screen moves to that month. Click a category: the list and the day graph follow.

## Review guide

1. `trendRange`: the first and last day.
2. "Everything else": does it still add up?

## Out of scope

- Heat maps, budgets, and comparing payment types in a graph.

## Notes / log
