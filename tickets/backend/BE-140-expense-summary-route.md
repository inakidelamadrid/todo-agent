# BE-140: `GET /expenses/summary`

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.2
- **Assigned agent / harness / model:**
- **Depends on:** [BE-137-save-and-find-expenses](BE-137-save-and-find-expenses.md), [BE-138-expense-crud-routes](BE-138-expense-crud-routes.md), [BE-139-total-expenses-by-period](BE-139-total-expenses-by-period.md)
- **Can run in parallel with:** BE-143, BE-144
- **Public endpoint?** no
- **PR target:** `feat/expenses-backend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~70 lines, 2 files plus tests, ~8 min

## Goal

The web app can ask for the totals behind its graphs.

## Why this ticket exists

It connects the repository and the pure totals. It is separate so that [BE-139-total-expenses-by-period](BE-139-total-expenses-by-period.md) stays free of HTTP.

## Read first

- `api/app/expenses/router.py` and `summary.py`.

## Design

- **Data flow:** query → `list_expenses(filters)` → `Row`s → `summarize` → `SummaryOut`.

## Packages

None new.

## Details

`GET /expenses/summary?from=&to=&bucket=&currency=&category=&paymentType=`

- Required: `from`, `to`, `bucket` (`day`, `week`, `month`) and `currency`. `category` and `paymentType` are optional.
- Limits: 92 days for `day`, 366 for `week` and `month`; longer answers `422`.
- **Declare it before `/expenses/{id}`**, or FastAPI reads "summary" as an id.

```json
{
  "from": "2026-12-21", "to": "2026-12-27", "bucket": "day", "currency": "MXN",
  "totalCents": 63990, "count": 2,
  "buckets": [{"start": "2026-12-21", "totalCents": 45000, "count": 1}],
  "byCategory": [{"category": "transport", "totalCents": 45000, "count": 1}],
  "byPaymentType": [{"paymentType": null, "totalCents": 18990, "count": 1}]
}
```

(Shortened: a real answer has seven day buckets and every category used.)

## Steps

1. `SummaryOut` in `schemas.py`.
2. The route.

## Tests

`api/tests/test_expense_summary_api.py`

- `test_total_equals_the_sum_of_the_list`: same filters on both routes.
- `test_currencies_are_never_mixed`
- `test_missing_currency_is_422`
- `test_day_bucket_over_92_days_is_422`
- `test_filters_apply_to_every_breakdown`
- `test_missing_and_wrong_key_are_401`: on every route this ticket adds.

## Acceptance criteria

- [ ] For the same filters, `totalCents` equals the sum of `GET /expenses`
- [ ] One currency per answer, always
- [ ] The route answers `401` without valid credentials
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

Create two expenses in `/docs`, then call the summary for this week and compare.

## Review guide

1. The route order in `router.py`.
2. No adding up in the route itself.

Should *not* be in the diff: changes to `summarize`.

## Out of scope

- The graphs → [FE-064-show-spending-by-day](../frontend/FE-064-show-spending-by-day.md), [FE-065-show-trend-and-categories](../frontend/FE-065-show-trend-and-categories.md).

## Notes / log
