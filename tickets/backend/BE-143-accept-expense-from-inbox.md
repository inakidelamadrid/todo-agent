# BE-143: Accepting an expense item creates the expense

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** [BE-137-save-and-find-expenses](BE-137-save-and-find-expenses.md), [BE-141-store-parsed-expense-details](BE-141-store-parsed-expense-details.md)
- **Can run in parallel with:** BE-140, BE-142, BE-144
- **Public endpoint?** no
- **PR target:** `feat/expenses-backend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~110 lines, 3 files plus tests, ~15 min

## Goal

`POST /inbox/{id}/accept` on an expense item creates one expense and returns it, instead of answering `409`.

## Why this ticket exists

This is the step from "the app noticed I spent money" to "the app recorded it".

## Read first

- `api/app/inbox/accept.py`: `task_from_item`, the pure conversion to imitate.
- `accept_item` in `api/app/inbox/router.py`.

## Design

- **Pattern:** pure conversion plus a thin route. The database's unique `inbox_item_id` is the last guard.
- **Data flow:** item → `expense_from_item(item, edits, created_on)` → `create_expense` → status `accepted`, in one transaction.

## Packages

None new.

## Details

**`ExpenseEdits`** (`api/app/inbox/schemas.py`): `description`, `amountCents`, `currency`, `category`, `paymentType`, `spentOn`, `note`. All optional, unknown fields rejected. Only `paymentType` may be null.

**`expense_from_item(...)`** (`accept.py`, pure) returns `ExpenseCreate` or `ExpenseCreateError`:

| Field | Default |
|---|---|
| `description` | the item's summary |
| `amountCents`, `currency` | the item's |
| `category` | the item's, or `other` |
| `paymentType` | the item's, or null |
| `spentOn` | the item's, or the day the item was created in Mexico City |

- An unsupported currency (`EUR`) or an amount of 0 without an edit answers `422` naming that field, so the form can ask.
- A future `spentOn` answers `422`.

**The route.** The body depends on the item's type: parse it with `TaskEdits` or `ExpenseEdits` after loading the item. A mismatch answers `422` in FastAPI's usual shape (raise `RequestValidationError`), so the web app's field errors keep working.

- Task or reminder: `{"item": …, "task": …}`, unchanged.
- Expense: `{"item": …, "expense": …}`.
- Note, or anything already accepted or discarded: `409`, unchanged.

**Accept all** still skips expenses.

## Steps

1. `ExpenseEdits` and `expense_from_item`, with tests.
2. The route.

## Tests

- `test_expense_from_item_uses_the_parsed_details`
- `test_old_item_without_details_uses_other_and_its_creation_day`
- `test_edits_win_over_parsed_values`
- `test_accept_creates_exactly_one_expense`
- `test_second_accept_is_409_and_creates_nothing`
- `test_unsupported_currency_is_422_on_currency`
- `test_task_edits_on_an_expense_are_422`
- `test_accept_all_still_skips_expenses`
- `test_accepting_a_task_is_unchanged`

## Acceptance criteria

- [ ] One item can never make two expenses
- [ ] If creating the expense fails, the item stays in the inbox
- [ ] An item from before [BE-142-teach-parser-spent-vs-to-pay](BE-142-teach-parser-spent-vs-to-pay.md) can be accepted
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

Dump `paid 250 gas` with the development splitter, accept it in `/docs`, then list `/expenses`.

## Review guide

1. `expense_from_item`: every default in the table?
2. The route: one transaction, and the task path unchanged?

Should *not* be in the diff: web changes.

## Out of scope

- The inbox screen → [FE-060-accept-expense-in-inbox](../frontend/FE-060-accept-expense-in-inbox.md).

## Notes / log
