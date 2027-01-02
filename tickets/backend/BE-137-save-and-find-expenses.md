# BE-137: Expense repository

- **Status:** review
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.2
- **Assigned agent / harness / model:**
- **Depends on:** [BE-136-create-expenses-table](../archived/backend/BE-136-create-expenses-table.md)
- **Can run in parallel with:** BE-139, BE-141, BE-144
- **Public endpoint?** no
- **PR target:** `feat/expenses-backend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~80 lines, 1 file plus tests, ~10 min

## Goal

Functions exist to create, list, get, update and delete expenses.

## Why this ticket exists

Routes, inbox acceptance and bill payments will all use these. Keeping SQL in one module makes each caller small.

## Read first

- `api/app/bills/repository.py`: one operation per function, a session in, no HTTP.

## Design

- **Pattern:** repository, as plain async functions.

## Packages

None new.

## Details

**`api/app/expenses/repository.py`** (new):

```python
@dataclass(frozen=True)
class ExpenseFilters:
    start: date            # inclusive
    end: date              # inclusive
    currency: Currency | None = None
    category: ExpenseCategory | None = None
    payment_type: PaymentType | None = None

async def create_expense(session, data: ExpenseCreate, *, inbox_item_id: UUID | None = None) -> Expense
async def list_expenses(session, filters: ExpenseFilters) -> list[Expense]
async def get_expense(session, expense_id: UUID) -> Expense | None
async def update_expense(session, expense: Expense, patch: ExpenseUpdate) -> Expense
async def delete_expense(session, expense: Expense) -> None
```

- Order: `spent_on` newest first, then `created_at` newest first, then `id`, so the order never changes between calls.
- `update_expense` uses `exclude_unset`, so an explicit `null` payment type clears it.
- Functions flush and never commit; `get_session` commits.

## Steps

1. Create, get and delete.
2. List with filters.
3. Update.

## Tests

`api/tests/test_expense_repository.py`

- `test_both_ends_of_the_range_are_included`
- `test_filters_combine`
- `test_newest_day_comes_first`
- `test_update_changes_only_sent_fields`
- `test_update_can_clear_the_payment_type`

## Acceptance criteria

- [ ] The first and last day of a range are both included
- [ ] The order is stable
- [ ] No function commits or raises an HTTP error
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

`make api-test`.

## Review guide

1. `list_expenses`: inclusive on both sides?
2. `update_expense`: unset and `null` are different things.

Should *not* be in the diff: totals, routes.

## Out of scope

- Routes → [BE-138-expense-crud-routes](BE-138-expense-crud-routes.md).
- Totals → [BE-139-total-expenses-by-period](BE-139-total-expenses-by-period.md).

## Notes / log

- Branch `idelamadrid/BE-137` from `feat/expenses-backend`, after BE-136 merged (PR #145).
- `get_expense` is `session.get`; the rest follow `bills/repository.py` one-to-one, including `update_expense` refresh to reload `updated_at`.
- Repository functions never commit; tests commit explicitly and assert before committing (expire-on-commit would otherwise trigger a lazy refresh outside the greenlet).
- 2027-01-01: Read in the sweep up to 501f4a3 with no fault in the code. Not archived: the API tests could not run in the reviewer's clone (see `reviews/2027-01-01-501f4a3.md`, finding 2).
