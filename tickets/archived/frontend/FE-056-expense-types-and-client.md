# FE-056: Expense types, period rules and API client

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-002: Expenses](../../../Epics/EPIC-002-expense-tracking-telegram.md) §5.1, §5.2
- **Assigned agent / harness / model:**
- **Depends on:** [BE-138-expense-crud-routes](../../backend/BE-138-expense-crud-routes.md)
- **Can run in parallel with:** FE-063, FE-071
- **PR target:** `feat/expenses-frontend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~140 lines, 4 files plus tests, ~12 min

## Goal

The web app knows what an expense is, which days belong to a week or month, and how to call `/expenses`.

## Why this ticket exists

Screens are easier to build and review when the rules under them are already tested.

## Read first

- `web/src/features/bills/model/types.ts`, `model/schedule.ts` and `api/client.ts`: the shape to imitate.
- `api/app/expenses/schemas.py`: the other side of the same model.

## Design

- **Pattern:** functional core plus a typed client with an injectable `fetch`.

## Packages

None new.

## Details

**`web/src/lib/paymentType.ts`** (new, shared with bills): `PaymentType` (`credit`, `debit`, `cash`, `transfer`, `other`), `PAYMENT_TYPES`, and `paymentTypeLabel(type: PaymentType | null)`, which gives "Credit", "Debit", "Cash", "Transfer", "Other" or "Not set".

**`web/src/features/expenses/model/types.ts`** (new): `ExpenseCategory`, `CATEGORIES`, `CATEGORY_LABEL`, `Expense`, `ExpenseInput`. All `readonly`. `Expense` includes `billId`, `billPeriod` and `inboxItemId`, each possibly null.

**`web/src/features/expenses/model/period.ts`** (new, pure):

- `type Period = { kind: 'week' | 'month'; start: DateKey }`
- `periodOf(kind, day)`: weeks start on Monday.
- `periodRange(period)`: `{ from, to }`, both included.
- `shiftPeriod(period, by)`, `isCurrentPeriod(period, today)`
- `formatPeriod(period)`: "Dec 21 – 27, 2026" or "December 2026"; "Dec 28, 2026 – Jan 3, 2027" across years.
- Work on `YYYY-MM-DD` parts, never `new Date('2026-12-21')`, which is read as UTC and can land on the day before.

**`web/src/features/expenses/api/client.ts`** (new): `listExpenses({ from, to, currency?, category?, paymentType? })`, `createExpense`, `updateExpense`, `deleteExpense`. Same `createRequest`, token and auth-failure wiring as bills.

## Steps

1. Payment types and expense types.
2. Period functions.
3. The client.

## Tests

- `a week starts on Monday, also for a Sunday`
- `shifting a month from January 31 gives February`
- `a week across new year shows both years`
- `periods don't move with the browser's timezone`: run with `TZ` set to Mexico City and to Tokyo.
- `list sends only the filters that are set`
- `an API error becomes ApiError with field errors`

## Acceptance criteria

- [ ] The lists match `api/app/expenses/schemas.py` word for word
- [ ] `period.ts` has no React, `fetch` or current-time call
- [ ] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [ ] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

`make web-test`.

## Review guide

1. `period.ts`: any date parsed as UTC?
2. The types against the API schema.

Should *not* be in the diff: components, a store.

## Out of scope

- The screen → [FE-057-expenses-list-screen](../../frontend/FE-057-expenses-list-screen.md).

## Notes / log
- 2027-01-01: Reviewed in the sweep up to 501f4a3 (in `main` through PR #159). Checked by code and tests only; the boxes that need a browser were not checked.
