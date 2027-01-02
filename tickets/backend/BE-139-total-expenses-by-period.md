# BE-139: Add up expenses by day, week or month (pure)

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.2, §5.7
- **Assigned agent / harness / model:**
- **Depends on:** [BE-135-define-expense-fields](../archived/backend/BE-135-define-expense-fields.md)
- **Can run in parallel with:** BE-136, BE-137, BE-138, BE-141, BE-144
- **Public endpoint?** no
- **PR target:** `feat/expenses-backend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~90 lines, 1 file plus tests, ~12 min

## Goal

One pure function turns a list of expenses into totals per period, per category and per payment type.

## Why this ticket exists

The graphs are only trustworthy if their numbers match the list. Date edges (Monday, month ends, new year) are where that breaks, so they get their own ticket with no database in the way.

## Read first

- `api/app/bills/domain.py`: pure functions over plain values.

## Design

- **Pattern:** functional core. Rows in, one frozen value out.

## Packages

None new. A year of personal expenses is a few thousand rows, so adding them up in Python is fast enough and easier to test than SQL.

## Details

**`api/app/expenses/summary.py`** (new):

```python
@dataclass(frozen=True)
class Row:
    spent_on: date
    amount_cents: int
    category: str
    payment_type: str | None

def bucket_start(day: date, bucket: Bucket) -> date      # Bucket = Literal["day", "week", "month"]
def bucket_starts(start: date, end: date, bucket: Bucket) -> tuple[date, ...]
def summarize(rows: Iterable[Row], start: date, end: date, bucket: Bucket) -> Summary
```

- Weeks start on Monday. The first week's start may be before `start`, but only rows from `start` to `end` count.
- Every bucket in the range is present, with 0 when empty.
- `Summary` (frozen): `total_cents`, `count`, `buckets` (`start`, `total_cents`, `count`), `by_category` and `by_payment_type` (`key`, `total_cents`, `count`).
- The two breakdowns leave out empty keys and sort by total, highest first, then by key.
- Rows of one currency only; the caller filters. The function has no currency argument, so it can't mix them.

## Steps

1. `bucket_start` and `bucket_starts`.
2. `summarize`.

## Tests

`api/tests/test_expense_summary.py`

- `test_sunday_and_monday_fall_in_different_weeks`
- `test_a_week_across_new_year_is_one_bucket`
- `test_february_in_a_leap_year`
- `test_empty_buckets_are_zero`
- `test_rows_outside_the_range_are_ignored`
- `test_buckets_categories_and_payment_types_all_add_up_to_the_total`
- `test_ties_are_sorted_by_name`

## Acceptance criteria

- [ ] The three breakdowns always add up to `total_cents`
- [ ] No clock, database or HTTP import in the module
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

`make api-test`.

## Review guide

1. `bucket_starts`: does it cover the first partial week?
2. The "add up" test: is it checking all three?

Should *not* be in the diff: SQL, a route.

## Out of scope

- The route → [BE-140-expense-summary-route](BE-140-expense-summary-route.md).

## Notes / log
